import { AndroidTVProtocol, pinKey } from '@/protocols/android-tv';
import { AndroidTVRemoteSession } from '@/protocols/android-tv/remote/AndroidTVRemoteSession';
import { TransportError } from '@/services/networking/SecureTransport';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';

import { createRemoteTv } from '../mocks/FakeAndroidTV';
import { MockTransport } from '../mocks/MockTransport';
import { MemoryKeyProvider, MemorySecretStore, nodeRandom } from '../helpers/nodeKeys';

const PIN = 'ab'.repeat(32);
const device = { id: 'tv-1', host: '192.168.0.50', manufacturer: 'TCL' };

const live: AndroidTVProtocol[] = [];
afterEach(async () => {
  await Promise.all(live.splice(0).map((p) => p.disconnect()));
});

function makeProtocol(transports: (() => MockTransport)[], secrets = new MemorySecretStore()) {
  let i = 0;
  const created: MockTransport[] = [];
  const protocol = new AndroidTVProtocol(device, {
    transportFactory: () => {
      const make = transports[Math.min(i++, transports.length - 1)]!;
      const t = make();
      created.push(t);
      return t;
    },
    identity: new ClientIdentityService(new MemoryKeyProvider(), nodeRandom, 'cli'),
    secrets,
    settings: {
      minKeyIntervalMs: 0,
      connectTimeoutMs: 1000,
      reconnectBaseDelayMs: 5,
      reconnectMaxDelayMs: 10,
      maxReconnectAttempts: 3,
    },
  });
  live.push(protocol);
  return { protocol, created, secrets };
}

const flush = () => new Promise((r) => setTimeout(r, 20));

describe('AndroidTVProtocol', () => {
  it('exige pareamento quando não há certificado fixado', async () => {
    const { protocol } = makeProtocol([() => createRemoteTv()]);
    await expect(protocol.connect()).rejects.toMatchObject({ code: 'PAIRING_REQUIRED' });
    expect(protocol.getState()).toBe('pairing-required');
    expect(await protocol.isPaired()).toBe(false);
  });

  it('conecta, envia o pin e expõe dados e recursos reais da TV', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol, created } = makeProtocol([() => createRemoteTv()], secrets);
    const states: string[] = [];
    protocol.onStateChange((s) => states.push(s));
    await protocol.connect();
    expect(protocol.isConnected()).toBe(true);
    expect(created[0]!.lastOptions).toMatchObject({ port: 6466, pinnedServerCertSha256: PIN });
    expect(await protocol.getDeviceInfo()).toMatchObject({ manufacturer: 'TCL', model: '50P635' });
    const caps = protocol.getCapabilities();
    expect(caps.keys.has('UP')).toBe(true);
    expect(caps.textInput).toBe(true);
    expect(caps.powerOnFromStandby).toBe('requires-tv-setting');
    await flush();
    expect(protocol.isPoweredOn()).toBe(true);
    expect(protocol.getVolume()).toEqual({ level: 15, max: 100, muted: false });
    expect(states).toEqual(['connecting', 'connected']);
  });

  it('traduz teclas para KEYCODE e direção corretas', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const tv = createRemoteTv();
    const { protocol } = makeProtocol([() => tv], secrets);
    await protocol.connect();
    await protocol.sendKey('UP');
    await protocol.sendKey('VOLUME_UP', 'LONG_START');
    await protocol.sendKey('VOLUME_UP', 'LONG_END');
    await protocol.sendKey('POWER');
    await flush();
    expect(tv.received).toEqual([
      { keyCode: 19, direction: 3 },
      { keyCode: 24, direction: 1 },
      { keyCode: 24, direction: 2 },
      { keyCode: 26, direction: 3 },
    ]);
  });

  it('não oferece recursos que a TV não anunciou', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol } = makeProtocol([() => createRemoteTv({ features: 1 | 2 })], secrets);
    await protocol.connect();
    const caps = protocol.getCapabilities();
    expect(caps.textInput).toBe(false);
    expect(caps.appLaunch).toBe(false);
    await expect(protocol.launchApp('https://x')).rejects.toMatchObject({
      code: 'UNSUPPORTED_COMMAND',
    });
  });

  it('entrada de texto exige campo ativo na TV', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol } = makeProtocol([() => createRemoteTv()], secrets);
    await protocol.connect();
    await expect(protocol.sendText('abc')).rejects.toMatchObject({ code: 'UNSUPPORTED_COMMAND' });
  });

  it('só fica pronto no remote_start: nenhuma tecla é perdida', async () => {
    const tv = createRemoteTv({ startDelayMs: 60, ignoreKeysAfterStartMs: 150 });
    const session = new AndroidTVRemoteSession(tv, {
      host: 'h',
      clientIdentityAlias: 'a',
      pinnedServerCertSha256: PIN,
      timeoutMs: 1000,
    });
    await session.connect();
    await session.sendKey(3, 3);
    await flush();
    expect(tv.dropped).toEqual([]);
    expect(tv.received).toEqual([{ keyCode: 3, direction: 3 }]);
    await session.close();
  });

  it('segue sem remote_start depois do tempo de tolerância', async () => {
    const tv = createRemoteTv({ startDelayMs: null });
    const session = new AndroidTVRemoteSession(tv, {
      host: 'h',
      clientIdentityAlias: 'a',
      pinnedServerCertSha256: PIN,
      timeoutMs: 1000,
      startGraceMs: 30,
    });
    await expect(session.connect()).resolves.toBeUndefined();
    expect(session.isOpen).toBe(true);
    await session.close();
  });

  it('responde aos pings da TV', async () => {
    const tv = createRemoteTv();
    const session = new AndroidTVRemoteSession(tv, {
      host: 'h',
      clientIdentityAlias: 'a',
      pinnedServerCertSha256: PIN,
      timeoutMs: 1000,
    });
    await session.connect();
    tv.deliver(Uint8Array.of(8, 66, 6, 8, 25, 16, 186, 223, 1));
    await flush();
    expect(tv.pongs).toEqual([25]);
    await session.close();
  });

  it('detecta TV sem resposta por inatividade', async () => {
    const tv = createRemoteTv();
    const session = new AndroidTVRemoteSession(tv, {
      host: 'h',
      clientIdentityAlias: 'a',
      pinnedServerCertSha256: PIN,
      timeoutMs: 1000,
      inactivityTimeoutMs: 50,
      startSettleMs: 0,
    });
    const closed = new Promise((r) => session.events.on('closed', r));
    await session.connect();
    await expect(closed).resolves.toMatchObject({ code: 'TIMEOUT' });
    expect(session.isOpen).toBe(false);
  });

  it('reconecta automaticamente após queda da rede', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol, created } = makeProtocol(
      [() => createRemoteTv(), () => createRemoteTv()],
      secrets,
    );
    const states: string[] = [];
    protocol.onStateChange((s) => states.push(s));
    await protocol.connect();
    created[0]!.drop(new TransportError('queda', 'UNREACHABLE'));
    // inclui a espera pós-remote_start (startSettleMs)
    await new Promise((r) => setTimeout(r, 700));
    expect(protocol.isConnected()).toBe(true);
    expect(created).toHaveLength(2);
    expect(states).toEqual(['connecting', 'connected', 'reconnecting', 'connected']);
  });

  it('desiste após o limite de tentativas e informa erro', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const down = () =>
      new MockTransport({ connectError: new TransportError('fora', 'UNREACHABLE') });
    const { protocol, created } = makeProtocol([() => createRemoteTv(), down], secrets);
    await protocol.connect();
    created[0]!.drop(new TransportError('queda', 'UNREACHABLE'));
    await new Promise((r) => setTimeout(r, 200));
    expect(protocol.getState()).toBe('error');
    expect(created).toHaveLength(4); // 1 conexão + 3 tentativas
  });

  it('certificado da TV diferente do fixado não reconecta e pede ação', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const mismatch = () =>
      new MockTransport({ connectError: new TransportError('cert', 'CERT_MISMATCH') });
    const { protocol } = makeProtocol([mismatch], secrets);
    await expect(protocol.connect()).rejects.toMatchObject({ code: 'CERTIFICATE_MISMATCH' });
    expect(protocol.getState()).toBe('error');
  });

  it('handshake TLS recusado indica que é preciso parear de novo', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const rejected = () =>
      new MockTransport({ connectError: new TransportError('handshake', 'TLS') });
    const { protocol } = makeProtocol([rejected], secrets);
    await expect(protocol.connect()).rejects.toMatchObject({ code: 'PAIRING_REQUIRED' });
    expect(protocol.getState()).toBe('pairing-required');
  });

  it('desconectar manualmente não dispara reconexão', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol, created } = makeProtocol(
      [() => createRemoteTv(), () => createRemoteTv()],
      secrets,
    );
    await protocol.connect();
    await protocol.disconnect();
    await new Promise((r) => setTimeout(r, 50));
    expect(created).toHaveLength(1);
    expect(protocol.getState()).toBe('disconnected');
    await expect(protocol.sendKey('UP')).rejects.toMatchObject({ code: 'NOT_CONNECTED' });
  });

  it('esquecer pareamento remove o certificado fixado', async () => {
    const secrets = new MemorySecretStore();
    await secrets.set(pinKey('tv-1'), PIN);
    const { protocol } = makeProtocol([() => createRemoteTv()], secrets);
    await protocol.forgetPairing();
    expect(await protocol.isPaired()).toBe(false);
  });
});
