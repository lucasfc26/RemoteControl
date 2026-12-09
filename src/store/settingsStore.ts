import { z } from 'zod';
import { create } from 'zustand';

import { kvStore } from '@/services/storage/kvStore';

const KEY = 'settings.v1';

export const settingsSchema = z.object({
  hapticsEnabled: z.boolean(),
  /** Tempo limite de conexão (ms), ajustável pelo usuário. */
  connectTimeoutMs: z.number().int().min(3000).max(30000),
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { hapticsEnabled: true, connectTimeoutMs: 8000 };

interface SettingsState extends Settings {
  loaded: boolean;
  load(): Promise<void>;
  update(patch: Partial<Settings>): Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  async load() {
    const raw = await kvStore.getItem(KEY).catch(() => null);
    let value = DEFAULT_SETTINGS;
    if (raw) {
      try {
        const r = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
        if (r.success) value = r.data;
      } catch {
        /* configuração corrompida: usa padrão */
      }
    }
    set({ ...value, loaded: true });
  },
  async update(patch) {
    const next = settingsSchema.parse({
      hapticsEnabled: get().hapticsEnabled,
      connectTimeoutMs: get().connectTimeoutMs,
      ...patch,
    });
    set(next);
    await kvStore.setItem(KEY, JSON.stringify(next));
  },
}));
