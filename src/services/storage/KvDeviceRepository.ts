import type { TVDevice } from '@/protocols/core';

import type { DeviceRepository } from './DeviceRepository';
import type { KeyValueStore } from './kvStore.types';
import { storedDeviceSchema, type StoredDevice } from './deviceSchema';

const KEY = 'devices.v1';

function toStored(d: TVDevice): StoredDevice {
  return {
    ...d,
    capabilities: d.capabilities
      ? { ...d.capabilities, keys: [...d.capabilities.keys] }
      : undefined,
  };
}

function fromStored(s: StoredDevice): TVDevice {
  return {
    ...s,
    capabilities: s.capabilities
      ? { ...s.capabilities, keys: new Set(s.capabilities.keys) }
      : undefined,
  };
}

/**
 * Lista de TVs persistida como JSON validado por Zod. Entradas inválidas
 * (ex.: arquivo corrompido ou versão antiga) são descartadas, não quebram o app.
 */
export class KvDeviceRepository implements DeviceRepository {
  constructor(private readonly kv: KeyValueStore) {}

  async list(): Promise<TVDevice[]> {
    const raw = await this.kv.getItem(KEY);
    if (!raw) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const r = storedDeviceSchema.safeParse(item);
      return r.success ? [fromStored(r.data)] : [];
    });
  }

  async get(id: string): Promise<TVDevice | undefined> {
    return (await this.list()).find((d) => d.id === id);
  }

  async save(device: TVDevice): Promise<void> {
    const all = await this.list();
    const next = all.some((d) => d.id === device.id)
      ? all.map((d) => (d.id === device.id ? device : d))
      : [...all, device];
    await this.kv.setItem(KEY, JSON.stringify(next.map(toStored)));
  }

  async remove(id: string): Promise<void> {
    const all = await this.list();
    await this.kv.setItem(KEY, JSON.stringify(all.filter((d) => d.id !== id).map(toStored)));
  }
}
