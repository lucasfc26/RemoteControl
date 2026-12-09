import { create } from 'zustand';

import type { TVDevice } from '@/protocols/core';
import type { DeviceRepository } from '@/services/storage/DeviceRepository';
import { KvDeviceRepository } from '@/services/storage/KvDeviceRepository';
import { kvStore } from '@/services/storage/kvStore';

interface DeviceState {
  devices: TVDevice[];
  loaded: boolean;
  load(): Promise<void>;
  upsert(device: TVDevice): Promise<void>;
  update(id: string, patch: Partial<TVDevice>): Promise<void>;
  remove(id: string): Promise<void>;
  byId(id: string): TVDevice | undefined;
}

export function createDeviceStore(repo: DeviceRepository) {
  return create<DeviceState>((set, get) => ({
    devices: [],
    loaded: false,
    async load() {
      set({ devices: await repo.list(), loaded: true });
    },
    async upsert(device) {
      await repo.save(device);
      const exists = get().devices.some((d) => d.id === device.id);
      set({
        devices: exists
          ? get().devices.map((d) => (d.id === device.id ? device : d))
          : [...get().devices, device],
      });
    },
    async update(id, patch) {
      const current = get().devices.find((d) => d.id === id);
      if (!current) return;
      await get().upsert({ ...current, ...patch, id });
    },
    async remove(id) {
      await repo.remove(id);
      set({ devices: get().devices.filter((d) => d.id !== id) });
    },
    byId(id) {
      return get().devices.find((d) => d.id === id);
    },
  }));
}

export const useDeviceStore = createDeviceStore(new KvDeviceRepository(kvStore));
