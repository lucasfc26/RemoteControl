/**
 * Regressão ponta a ponta sobre TLS real (localhost): pareamento completo,
 * fixação do certificado, conexão do controle e envio de teclas, usando o
 * mesmo AndroidTVProtocol do app. A "TV" é um simulador de testes; isto NÃO
 * substitui o teste com a TCL real.
 */
import { generateKeyPairSync, sign } from 'crypto';
import * as net from 'net';
import * as tls from 'tls';

import { AndroidTVProtocol } from '@/protocols/android-tv';
import {
  certificateToPem,
  createSelfSignedCertificate,
  parsePkcs1PublicKey,
} from '@/protocols/android-tv/crypto/x509';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';
import { bytesToBase64 } from '@/utils/bytes';

import { NodeTlsTransport } from '../../tools/node/NodeTlsTransport';
import { createPairingTv, createRemoteTv, validCodeFor } from '../mocks/FakeAndroidTV';
import type { MockTransport } from '../mocks/MockTransport';
import { MemoryKeyProvider, MemorySecretStore, nodeRandom } from '../helpers/nodeKeys';

async function tvIdentity() {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const der = await createSelfSignedCertificate({
    commonName: 'TCL TV',
    publicKey: parsePkcs1PublicKey(
      new Uint8Array(pair.publicKey.export({ format: 'der', type: 'pkcs1' })),
    ),
    serialNumber: Uint8Array.of(7),
    notBefore: new Date(Date.now() - 1000),
    notAfter: new Date(Date.now() + 86400_000),
    sign: async (tbs) => new Uint8Array(sign('sha256', tbs, pair.privateKey)),
  });
  return {
    ...pair,
    der,
    keyPem: pair.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
    certPem: certificateToPem(der, bytesToBase64),
  };
}

/** Liga um socket TLS ao simulador (MockTransport do lado TV). */
async function bridge(socket: tls.TLSSocket, tv: MockTransport) {
  tv.onData((b) => socket.write(b));
  socket.on('data', (d: Buffer) => void tv.write(new Uint8Array(d)).catch(() => undefined));
  socket.on('error', () => undefined);
  await tv.connect({ host: 'local', port: 0, clientIdentityAlias: '', timeoutMs: 1000 });
}

describe('ponta a ponta sobre TLS (simulador)', () => {
  it('pareia, fixa o certificado, conecta e envia teclas', async () => {
    const tv = await tvIdentity();
    const keys = new MemoryKeyProvider();
    const identity = new ClientIdentityService(keys, nodeRandom, 'cli');
    await identity.ensure();
    const clientPub = keys.publicKeyOf('cli');
    const code = validCodeFor(clientPub, tv.publicKey);
    const remoteTvs: ReturnType<typeof createRemoteTv>[] = [];

    const serverOpts = {
      key: tv.keyPem,
      cert: tv.certPem,
      requestCert: true,
      rejectUnauthorized: false,
    };
    const pairingServer = tls.createServer(
      serverOpts,
      (s) =>
        void bridge(
          s,
          createPairingTv({
            serverCertDer: tv.der,
            serverPublicKey: tv.publicKey,
            clientPublicKey: clientPub,
          }),
        ),
    );
    const remoteServer = tls.createServer(serverOpts, (s) => {
      const r = createRemoteTv();
      remoteTvs.push(r);
      void bridge(s, r);
    });
    await new Promise<void>((r) => pairingServer.listen(0, '127.0.0.1', r));
    await new Promise<void>((r) => remoteServer.listen(0, '127.0.0.1', r));

    const pemFor = async () => ({
      keyPem: keys.keys.get('cli')!.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
      certPem: certificateToPem((await keys.getCertificate('cli'))!, bytesToBase64),
    });
    const protocol = new AndroidTVProtocol(
      { id: 'tv', host: '127.0.0.1', manufacturer: 'TCL' },
      {
        transportFactory: () => new NodeTlsTransport(pemFor),
        identity,
        secrets: new MemorySecretStore(),
        settings: {
          pairingPort: (pairingServer.address() as net.AddressInfo).port,
          remotePort: (remoteServer.address() as net.AddressInfo).port,
          minKeyIntervalMs: 0,
          autoReconnect: false,
          connectTimeoutMs: 3000,
        },
      },
    );

    try {
      await expect(protocol.connect()).rejects.toMatchObject({ code: 'PAIRING_REQUIRED' });
      await protocol.startPairing();
      await protocol.submitPairingCode(code);
      expect(await protocol.isPaired()).toBe(true);

      await protocol.connect();
      expect(protocol.isConnected()).toBe(true);
      expect((await protocol.getDeviceInfo()).model).toBe('50P635');
      await protocol.sendKey('HOME');
      await protocol.sendKey('OK');
      await new Promise((r) => setTimeout(r, 100));
      expect(remoteTvs[0]!.received.map((k) => k.keyCode)).toEqual([3, 23]);
    } finally {
      await protocol.disconnect();
      await new Promise<void>((r) => pairingServer.close(() => r()));
      await new Promise<void>((r) => remoteServer.close(() => r()));
    }
  });
});
