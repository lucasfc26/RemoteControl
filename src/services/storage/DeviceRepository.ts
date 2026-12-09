import type { TVDevice } from '@/protocols/core';

/** Persistência dos metadados (não sensíveis) das TVs cadastradas. */
export interface DeviceRepository {
  list(): Promise<TVDevice[]>;
  get(id: string): Promise<TVDevice | undefined>;
  save(device: TVDevice): Promise<void>;
  remove(id: string): Promise<void>;
}
