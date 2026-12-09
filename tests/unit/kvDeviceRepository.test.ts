import type { TVDevice } from '@/protocols/core';
import { KvDeviceRepository } from '@/services/storage/KvDeviceRepository';
import type { KeyValueStore } from '@/services/storage/kvStore.types';

class MemoryKv implements KeyValueStore {
  readonly data = new Map<string, string>();
  async getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  async removeItem(key: string) {
    this.data.delete(key);
  }
}

const device = (id: string, name = 'TV'): TVDevice => ({
  id,
  name,
  host: '192.168.18.60',
  platform: 'google-tv',
  protocol: 'android-tv-remote-v2',
  services: [{ type: '_androidtvremote2._tcp', host: '192.168.18.60', port: 6466, source: 'mdns' }],
  paired: true,
  createdAt: '2026-12-09T00:00:00.000Z',
  capabilities: {
    keys: new Set(['UP', 'OK']),
    longPress: true,
    textInput: true,
    appLaunch: true,
    volumeState: true,
    powerState: true,
    powerOnFromStandby: 'requires-tv-setting',
  },
});

describe('KvDeviceRepository', () => {
  it('salva, atualiza, lista e remove preservando o Set de teclas', async () => {
    const kv = new MemoryKv();
    const repo = new KvDeviceRepository(kv);
    expect(await repo.list()).toEqual([]);
    await repo.save(device('a'));
    await repo.save(device('b'));
    await repo.save(device('a', 'Renomeada'));
    const all = await repo.list();
    expect(all.map((d) => [d.id, d.name])).toEqual([
      ['a', 'Renomeada'],
      ['b', 'TV'],
    ]);
    expect(all[0]?.capabilities?.keys).toBeInstanceOf(Set);
    expect(all[0]?.capabilities?.keys.has('OK')).toBe(true);
    expect((await repo.get('b'))?.id).toBe('b');
    await repo.remove('a');
    expect((await repo.list()).map((d) => d.id)).toEqual(['b']);
  });

  it('JSON corrompido ou não-array resulta em lista vazia', async () => {
    const kv = new MemoryKv();
    const repo = new KvDeviceRepository(kv);
    kv.data.set('devices.v1', '{oops');
    expect(await repo.list()).toEqual([]);
    kv.data.set('devices.v1', '{"a":1}');
    expect(await repo.list()).toEqual([]);
  });

  it('descarta entradas inválidas sem perder as válidas', async () => {
    const kv = new MemoryKv();
    const repo = new KvDeviceRepository(kv);
    await repo.save(device('ok'));
    const stored = JSON.parse(kv.data.get('devices.v1') ?? '[]') as unknown[];
    kv.data.set('devices.v1', JSON.stringify([...stored, { id: 'ruim', host: '8.8.8.8' }]));
    expect((await repo.list()).map((d) => d.id)).toEqual(['ok']);
  });
});
