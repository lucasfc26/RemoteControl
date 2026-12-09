const mockMemory = new Map<string, string>();

jest.mock('@/services/storage/kvStore', () => ({
  kvStore: {
    getItem: async (k: string) => mockMemory.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockMemory.set(k, v),
    removeItem: async (k: string) => void mockMemory.delete(k),
  },
}));

import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';

beforeEach(() => {
  mockMemory.clear();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, loaded: false });
});

describe('settingsStore', () => {
  it('sem dados salvos usa o padrão', async () => {
    await useSettingsStore.getState().load();
    expect(useSettingsStore.getState()).toMatchObject({ ...DEFAULT_SETTINGS, loaded: true });
  });

  it('persiste e recarrega alterações', async () => {
    await useSettingsStore.getState().update({ hapticsEnabled: false, connectTimeoutMs: 12000 });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, loaded: false });
    await useSettingsStore.getState().load();
    expect(useSettingsStore.getState()).toMatchObject({
      hapticsEnabled: false,
      connectTimeoutMs: 12000,
    });
  });

  it('rejeita valores fora da faixa', async () => {
    await expect(useSettingsStore.getState().update({ connectTimeoutMs: 100 })).rejects.toThrow();
    expect(useSettingsStore.getState().connectTimeoutMs).toBe(DEFAULT_SETTINGS.connectTimeoutMs);
  });

  it('configuração corrompida ou inválida volta ao padrão', async () => {
    mockMemory.set('settings.v1', '{nope');
    await useSettingsStore.getState().load();
    expect(useSettingsStore.getState().connectTimeoutMs).toBe(8000);
    mockMemory.set('settings.v1', JSON.stringify({ connectTimeoutMs: 1 }));
    await useSettingsStore.getState().load();
    expect(useSettingsStore.getState().connectTimeoutMs).toBe(8000);
  });
});
