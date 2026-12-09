import { CommandQueue } from '@/utils/CommandQueue';

function fakeClock() {
  let t = 0;
  return {
    now: () => t,
    sleep: async (ms: number) => {
      t += ms;
    },
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('CommandQueue', () => {
  it('executa em ordem respeitando o intervalo mínimo', async () => {
    const clock = fakeClock();
    const q = new CommandQueue({ minIntervalMs: 100, maxQueueLength: 10, ...clock });
    const times: number[] = [];
    await Promise.all(
      [1, 2, 3].map(() => q.enqueue({ run: async () => void times.push(clock.now()) })),
    );
    expect(times).toEqual([0, 100, 200]);
  });

  it('descarta comando duplicado ainda pendente', async () => {
    const clock = fakeClock();
    const q = new CommandQueue({ minIntervalMs: 50, maxQueueLength: 10, ...clock });
    const sent: string[] = [];
    const run = (k: string) => async () => void sent.push(k);
    const results = await Promise.all([
      q.enqueue({ dedupeKey: 'A', run: run('A1') }),
      q.enqueue({ dedupeKey: 'B', run: run('B') }),
      q.enqueue({ dedupeKey: 'B', run: run('B2') }),
    ]);
    expect(sent).toEqual(['A1', 'B']);
    expect(results).toEqual(['sent', 'sent', 'deduplicated']);
  });

  it('propaga falha do comando sem travar a fila', async () => {
    const q = new CommandQueue({ minIntervalMs: 0, maxQueueLength: 10, ...fakeClock() });
    await expect(q.enqueue({ run: async () => Promise.reject(new Error('rede')) })).rejects.toThrow(
      'rede',
    );
    await expect(q.enqueue({ run: async () => undefined })).resolves.toBe('sent');
  });

  it('recusa quando a fila está cheia e limpa pendentes', async () => {
    const q = new CommandQueue({ minIntervalMs: 0, maxQueueLength: 1, ...fakeClock() });
    let release!: () => void;
    const first = q.enqueue({ run: () => new Promise<void>((r) => (release = r)) });
    const second = q.enqueue({ run: async () => undefined });
    await expect(q.enqueue({ run: async () => undefined })).rejects.toThrow(/cheia/);
    q.clear(new Error('desconectado'));
    await expect(second).rejects.toThrow('desconectado');
    release();
    await expect(first).resolves.toBe('sent');
  });
});
