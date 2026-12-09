import {
  manualCandidate,
  mergeDiscovered,
  removeDiscovered,
} from '@/features/device-discovery/mergeDiscovered';
import type { DetectedService } from '@/protocols/core';

const HOST = '192.168.18.60';
const remote: DetectedService = {
  type: '_androidtvremote2._tcp',
  host: HOST,
  port: 6466,
  source: 'mdns',
};
const cast: DetectedService = {
  type: '_googlecast._tcp',
  host: HOST,
  port: 8009,
  source: 'mdns',
  txt: { fn: 'TV da sala', md: '50P635' },
};

describe('mergeDiscovered', () => {
  it('agrupa serviços do mesmo IP e usa fn/md do Google Cast', () => {
    let list = mergeDiscovered([], 'Smart TV', remote);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Smart TV', controllable: true });
    list = mergeDiscovered(list, 'TCL-0123456789abcdef0123456789abcdef', cast);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ host: HOST, name: 'TV da sala', model: '50P635' });
    expect(list[0]?.services.map((s) => s.type).sort()).toEqual([
      '_androidtvremote2._tcp',
      '_googlecast._tcp',
    ]);
  });

  it('só Google Cast não é controlável e remove o sufixo uuid do nome', () => {
    const list = mergeDiscovered([], 'TCL-0123456789abcdef0123456789abcdef', {
      ...cast,
      txt: undefined,
    });
    expect(list[0]).toMatchObject({ name: 'TCL', controllable: false });
  });

  it('reanúncio do mesmo serviço não duplica', () => {
    const list = mergeDiscovered(mergeDiscovered([], 'Smart TV', remote), 'Smart TV', remote);
    expect(list[0]?.services).toHaveLength(1);
  });

  it('IPs diferentes viram itens diferentes', () => {
    const list = mergeDiscovered(mergeDiscovered([], 'A', remote), 'B', {
      ...remote,
      host: '192.168.18.61',
    });
    expect(list.map((d) => d.host)).toEqual([HOST, '192.168.18.61']);
  });
});

describe('removeDiscovered', () => {
  it('remove só o serviço que saiu e recalcula controllable', () => {
    const list = mergeDiscovered(mergeDiscovered([], 'Smart TV', remote), 'x', cast);
    const after = removeDiscovered(list, 'Smart TV', '_androidtvremote2._tcp');
    expect(after).toHaveLength(1);
    expect(after[0]?.controllable).toBe(false);
    expect(removeDiscovered(after, 'x', '_googlecast._tcp')).toEqual([]);
  });
});

describe('manualCandidate', () => {
  it('assume Android TV Remote v2 na porta 6466', () => {
    expect(manualCandidate('192.168.0.10')).toMatchObject({
      host: '192.168.0.10',
      controllable: true,
      services: [{ type: '_androidtvremote2._tcp', port: 6466, source: 'manual' }],
    });
  });
});
