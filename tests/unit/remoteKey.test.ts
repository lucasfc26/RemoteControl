import { REMOTE_KEYS, REMOTE_KEY_GROUP, REPEATABLE_KEYS, isRemoteKey } from '@/protocols/core';

describe('RemoteKey', () => {
  it('todas as teclas têm grupo definido', () => {
    for (const key of REMOTE_KEYS) {
      expect(REMOTE_KEY_GROUP[key]).toBeDefined();
    }
  });

  it('não há teclas duplicadas', () => {
    expect(new Set(REMOTE_KEYS).size).toBe(REMOTE_KEYS.length);
  });

  it('teclas repetíveis são teclas válidas', () => {
    for (const key of REPEATABLE_KEYS) {
      expect(isRemoteKey(key)).toBe(true);
    }
  });

  it('isRemoteKey rejeita valores desconhecidos', () => {
    expect(isRemoteKey('UP')).toBe(true);
    expect(isRemoteKey('up')).toBe(false);
    expect(isRemoteKey('SELF_DESTRUCT')).toBe(false);
    expect(isRemoteKey(42)).toBe(false);
  });
});
