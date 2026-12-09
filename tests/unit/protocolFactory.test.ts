import {
  NO_CAPABILITIES,
  TVProtocolFactory,
  UnsupportedDeviceError,
  type DetectedService,
  type ProtocolDescriptor,
  type TVDevice,
  type TVRemoteProtocol,
} from '@/protocols/core';

function fakeProtocol(id: string): TVRemoteProtocol {
  return {
    id,
    connect: jest.fn(),
    disconnect: jest.fn(),
    isConnected: () => false,
    sendKey: jest.fn(),
    getDeviceInfo: jest.fn(),
    getCapabilities: () => NO_CAPABILITIES,
    onStateChange: () => () => undefined,
  };
}

const byServiceType =
  (type: string) =>
  (services: readonly DetectedService[]): boolean =>
    services.some((s) => s.type === type);

const atv: ProtocolDescriptor = {
  id: 'android-tv-remote-v2',
  platform: 'google-tv',
  priority: 10,
  matches: byServiceType('_androidtvremote2._tcp'),
  create: () => fakeProtocol('android-tv-remote-v2'),
};

const lg: ProtocolDescriptor = {
  id: 'lg-webos',
  platform: 'webos',
  priority: 5,
  matches: byServiceType('_lg-test._tcp'),
  create: () => fakeProtocol('lg-webos'),
};

const svc = (type: string): DetectedService => ({
  type,
  host: '192.168.0.10',
  port: 6466,
  source: 'mdns',
});

const device = (protocol: TVDevice['protocol']): TVDevice => ({
  id: 'tv-1',
  name: 'Sala',
  host: '192.168.0.10',
  platform: 'google-tv',
  protocol,
  services: [],
  paired: false,
  createdAt: '2026-12-09T00:00:00.000Z',
});

describe('TVProtocolFactory', () => {
  it('seleciona pelo serviço detectado, não pela marca', () => {
    const factory = new TVProtocolFactory().register(atv).register(lg);
    expect(factory.detect([svc('_androidtvremote2._tcp')]).map((d) => d.id)).toEqual([
      'android-tv-remote-v2',
    ]);
  });

  it('não retorna nada quando nenhum serviço conhecido foi visto', () => {
    const factory = new TVProtocolFactory().register(atv);
    expect(factory.detect([svc('_http._tcp')])).toEqual([]);
  });

  it('ordena por prioridade quando há mais de um compatível', () => {
    const factory = new TVProtocolFactory().register(lg).register(atv);
    const found = factory.detect([svc('_lg-test._tcp'), svc('_androidtvremote2._tcp')]);
    expect(found.map((d) => d.id)).toEqual(['android-tv-remote-v2', 'lg-webos']);
  });

  it('cria a implementação do protocolo registrado', () => {
    const factory = new TVProtocolFactory().register(atv);
    expect(factory.create(device('android-tv-remote-v2')).id).toBe('android-tv-remote-v2');
  });

  it('falha explicitamente para protocolo não implementado', () => {
    const factory = new TVProtocolFactory().register(atv);
    expect(() => factory.create(device('samsung-tizen'))).toThrow(UnsupportedDeviceError);
  });

  it('impede registro duplicado', () => {
    const factory = new TVProtocolFactory().register(atv);
    expect(() => factory.register(atv)).toThrow();
  });
});
