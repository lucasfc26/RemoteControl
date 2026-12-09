import {
  isPrivateIPv4,
  manualHostSchema,
  storedDeviceSchema,
} from '@/services/storage/deviceSchema';

describe('validação de IP manual', () => {
  it.each(['192.168.0.50', '10.0.0.2', '172.16.5.4', '172.31.255.254'])('aceita %s', (ip) => {
    expect(manualHostSchema.safeParse(ip).success).toBe(true);
  });

  it.each(['8.8.8.8', '172.32.0.1', '256.1.1.1', '192.168.0', 'tv.local', ''])(
    'rejeita %s',
    (ip) => {
      expect(manualHostSchema.safeParse(ip).success).toBe(false);
    },
  );

  it('isPrivateIPv4 trata entradas incompletas', () => {
    expect(isPrivateIPv4('192')).toBe(false);
  });
});

describe('storedDeviceSchema', () => {
  const valid = {
    id: 'tv-1',
    name: 'TV da sala',
    host: '192.168.0.50',
    platform: 'google-tv',
    protocol: 'android-tv-remote-v2',
    services: [
      { type: '_androidtvremote2._tcp', host: '192.168.0.50', port: 6466, source: 'mdns' },
    ],
    paired: true,
    createdAt: '2026-12-09T00:00:00.000Z',
  };

  it('aceita um dispositivo válido', () => {
    expect(storedDeviceSchema.safeParse(valid).success).toBe(true);
  });

  it('rejeita tecla desconhecida nas capacidades', () => {
    const result = storedDeviceSchema.safeParse({
      ...valid,
      capabilities: {
        keys: ['UP', 'TELEPORT'],
        longPress: true,
        textInput: false,
        appLaunch: false,
        volumeState: true,
        powerState: true,
        powerOnFromStandby: 'unknown',
      },
    });
    expect(result.success).toBe(false);
  });

  it('rejeita porta inválida', () => {
    const result = storedDeviceSchema.safeParse({
      ...valid,
      services: [{ ...valid.services[0], port: 70000 }],
    });
    expect(result.success).toBe(false);
  });
});
