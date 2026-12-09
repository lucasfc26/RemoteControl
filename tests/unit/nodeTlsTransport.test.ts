/**
 * Regressão do transporte TLS real (node:tls) contra um servidor local:
 * certificado de cliente apresentado, pinning e mapeamento de erros.
 */
import { createHash, generateKeyPairSync, sign } from 'crypto';
import * as net from 'net';
import * as tls from 'tls';

import {
  certificateToPem,
  createSelfSignedCertificate,
  parsePkcs1PublicKey,
} from '@/protocols/android-tv/crypto/x509';
import { bytesToBase64 } from '@/utils/bytes';

import { NodeTlsTransport } from '../../tools/node/NodeTlsTransport';

async function makeIdentity(cn: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const der = await createSelfSignedCertificate({
    commonName: cn,
    publicKey: parsePkcs1PublicKey(
      new Uint8Array(publicKey.export({ format: 'der', type: 'pkcs1' })),
    ),
    serialNumber: Uint8Array.of(1, 2, 3),
    notBefore: new Date(Date.now() - 1000),
    notAfter: new Date(Date.now() + 86400_000),
    sign: async (tbs) => new Uint8Array(sign('sha256', tbs, privateKey)),
  });
  return {
    der,
    keyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
    certPem: certificateToPem(der, bytesToBase64),
  };
}

let server: tls.Server;
let port: number;
let serverId: Awaited<ReturnType<typeof makeIdentity>>;
let clientId: Awaited<ReturnType<typeof makeIdentity>>;
let lastClientCert: Buffer | undefined;

beforeAll(async () => {
  serverId = await makeIdentity('TV');
  clientId = await makeIdentity('Smart Remote');
  server = tls.createServer(
    { key: serverId.keyPem, cert: serverId.certPem, requestCert: true, rejectUnauthorized: false },
    (socket) => {
      lastClientCert = socket.getPeerCertificate(true)?.raw;
      socket.on('data', (d) => socket.write(d)); // eco
    },
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as net.AddressInfo).port;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

const transport = () =>
  new NodeTlsTransport(async () => ({ keyPem: clientId.keyPem, certPem: clientId.certPem }));
const pin = () => createHash('sha256').update(serverId.der).digest('hex');

describe('NodeTlsTransport', () => {
  it('apresenta o certificado do cliente e expõe o certificado da TV', async () => {
    const t = transport();
    await t.connect({ host: '127.0.0.1', port, clientIdentityAlias: 'x', timeoutMs: 3000 });
    expect(Buffer.from(t.getPeerCertificate()!).equals(Buffer.from(serverId.der))).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(lastClientCert && Buffer.from(lastClientCert).equals(Buffer.from(clientId.der))).toBe(
      true,
    );
    await t.close();
  });

  it('aceita o certificado fixado e troca dados', async () => {
    const t = transport();
    const received: number[] = [];
    t.onData((c) => received.push(...c));
    await t.connect({
      host: '127.0.0.1',
      port,
      clientIdentityAlias: 'x',
      timeoutMs: 3000,
      pinnedServerCertSha256: pin(),
    });
    await t.write(Uint8Array.of(1, 2, 3));
    await new Promise((r) => setTimeout(r, 50));
    expect(received).toEqual([1, 2, 3]);
    await t.close();
  });

  it('recusa certificado diferente do fixado', async () => {
    const t = transport();
    await expect(
      t.connect({
        host: '127.0.0.1',
        port,
        clientIdentityAlias: 'x',
        timeoutMs: 3000,
        pinnedServerCertSha256: '00'.repeat(32),
      }),
    ).rejects.toMatchObject({ code: 'CERT_MISMATCH' });
  });

  it('porta fechada gera REFUSED', async () => {
    const free = net.createServer();
    await new Promise<void>((r) => free.listen(0, '127.0.0.1', r));
    const closedPort = (free.address() as net.AddressInfo).port;
    await new Promise<void>((r) => free.close(() => r()));
    await expect(
      transport().connect({
        host: '127.0.0.1',
        port: closedPort,
        clientIdentityAlias: 'x',
        timeoutMs: 3000,
      }),
    ).rejects.toMatchObject({ code: 'REFUSED' });
  });

  it('notifica fechamento pelo servidor', async () => {
    const t = transport();
    await t.connect({ host: '127.0.0.1', port, clientIdentityAlias: 'x', timeoutMs: 3000 });
    const closed = new Promise((r) => t.onClose(r));
    for (const c of await new Promise<tls.TLSSocket[]>((r) => server.getConnections(() => r([]))))
      c.destroy();
    await t.close();
    await expect(closed).resolves.toBeUndefined();
  });
});
