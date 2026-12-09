import Storage from 'expo-sqlite/kv-store';

import type { KeyValueStore } from './kvStore.types';

/** Armazenamento local (SQLite) para dados não sensíveis. */
export const kvStore: KeyValueStore = {
  getItem: (key) => Storage.getItem(key),
  setItem: (key, value) => Storage.setItem(key, value),
  removeItem: (key) => Storage.removeItem(key),
};
