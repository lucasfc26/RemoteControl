import type { KeyValueStore } from './kvStore.types';

/** Pré-visualização no navegador (Windows): localStorage. */
export const kvStore: KeyValueStore = {
  getItem: async (key) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key, value) => globalThis.localStorage?.setItem(key, value),
  removeItem: async (key) => globalThis.localStorage?.removeItem(key),
};
