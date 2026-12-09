import { ProtocolError } from '@/protocols/core/errors';
import { AndroidTVPairingSession } from '@/protocols/android-tv/pairing/AndroidTVPairingSession';
import { sha256Hex } from '@/protocols/android-tv/crypto/pairingSecret';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';
import { TransportError } from '@/services/networking/SecureTransport';

import { createPairingTv, generateRsa, validCodeFor } from '../mocks/FakeAndroidTV';
import { MockTransport } from '../mocks/MockTransport';
import { MemoryKeyProvider, nodeRandom } from '../helpers/nodeKeys';
import { ClientIdentityService as _C } from '@/services/security/ClientIdentityService';

async function setup(opts: { rejectSecret?: boolean } = {}) {
  const keys = new MemoryKeyProvider();
  const identity = await new ClientIdentityService(keys, nodeRandom, 'cli').ensure();
  const server = generateRsa();
  const serverCertDer = await new _C(
    {
      ...keys,
      getCertificate: async () => undefined,
      generateKeyPair: async () =>
        new Uint8Array(server.publicKey.export({ format: 'der', type: 'pkcs1' })),
      sign: async (_a: string, d: Uint8Array) =>
        new Uint8Array(require('crypto').sign('sha256', d, server.privateKey)),
      storeCertificate: async () => undefined,
      deleteIdentity: async () => undefined,
    },
    nodeRandom,
    'tv',
  )
    .ensure()
    .then((i) => i.certificateDer);
  const tv = createPairingTv({
    serverCertDer,
    serverPublicKey: server.publicKey,
    clientPublicKey: keys.publicKeyOf('cli'),
    rejectSecret: opts.rejectSecret,
  });
  const code = validCodeFor(keys.publicKeyOf('cli'), server.publicKey);
  const phases: string[] = [];
  const session = new AndroidTVPairingSession(
    tv,
    identity,
    { host: '192.168.0.50', timeoutMs: 2000 },
    (p) => phases.push(p),
  );
  return { session, tv, code, phases, serverCertDer };
}

describe('pareamento Android TV v2', () => {
  it('negocia até a TV exibir o código e conclui com código correto', async () => {
    const { session, tv, code, phases, serverCertDer } = await setup();
    await session.start();
    expect(session.currentPhase).toBe('awaiting-code');
    expect(tv.lastOptions).toMatchObject({ host: '192.168.0.50', port: 6467 });
    expect(tv.lastOptions?.pinnedServerCertSha256).toBeUndefined();
    const result = await session.submitCode(code);
    expect(result.serverCertSha256).toBe(sha256Hex(serverCertDer));
    expect(result.serverName).toBe('TCL TV');
    expect(phases).toEqual(['connecting', 'negotiating', 'awaiting-code', 'verifying', 'paired']);
    expect(tv.connected).toBe(false);
  });

  it('código com soma errada é recusado localmente e permite nova tentativa', async () => {
    const { session, code } = await setup();
    await session.start();
    const wrong =
      ((parseInt(code.slice(0, 2), 16) + 1) % 256).toString(16).padStart(2, '0') + code.slice(2);
    await expect(session.submitCode(wrong)).rejects.toMatchObject({ code: 'INVALID_PAIRING_CODE' });
    expect(session.currentPhase).toBe('awaiting-code');
    await expect(session.submitCode(code)).resolves.toBeDefined();
  });

  it('TV recusando o segredo gera erro de código', async () => {
    const { session, code } = await setup({ rejectSecret: true });
    await session.start();
    await expect(session.submitCode(code)).rejects.toMatchObject({ code: 'INVALID_PAIRING_CODE' });
    expect(session.currentPhase).toBe('failed');
  });

  it('falha de conexão vira erro de rede/timeout', async () => {
    const keys = new MemoryKeyProvider();
    const identity = await new ClientIdentityService(keys, nodeRandom, 'x').ensure();
    const t = new MockTransport({ connectError: new TransportError('sem resposta', 'TIMEOUT') });
    const session = new AndroidTVPairingSession(t, identity, { host: '10.0.0.9', timeoutMs: 500 });
    await expect(session.start()).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('TV que fecha a conexão no meio rejeita o pareamento', async () => {
    const keys = new MemoryKeyProvider();
    const identity = await new ClientIdentityService(keys, nodeRandom, 'y').ensure();
    const t = new MockTransport({ onWrite: (tv) => tv.drop() });
    const session = new AndroidTVPairingSession(t, identity, { host: '10.0.0.9', timeoutMs: 1000 });
    await expect(session.start()).rejects.toBeInstanceOf(ProtocolError);
  });

  it('não aceita código antes de iniciar', async () => {
    const { session } = await setup();
    await expect(session.submitCode('ABCDEF')).rejects.toMatchObject({ code: 'PAIRING_REQUIRED' });
  });
});
