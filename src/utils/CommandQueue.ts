/**
 * Fila serial de comandos com limitação de frequência e proteção contra
 * duplicados: um comando idêntico que já está na fila (ainda não enviado)
 * não é enfileirado de novo, evitando rajadas por toques repetidos.
 */
export interface QueuedCommand {
  /** Chave de deduplicação (ex.: "SHORT:VOLUME_UP"). Undefined = nunca deduplicar. */
  dedupeKey?: string;
  run: () => Promise<void>;
}

export interface CommandQueueOptions {
  minIntervalMs: number;
  maxQueueLength: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class CommandQueue {
  private queue: (QueuedCommand & { resolve: () => void; reject: (e: unknown) => void })[] = [];
  private running = false;
  private lastRunAt = -Infinity;

  constructor(private readonly options: CommandQueueOptions) {}

  get size(): number {
    return this.queue.length;
  }

  /** Resolve quando o comando é enviado; 'deduplicated' se foi descartado por duplicidade. */
  enqueue(command: QueuedCommand): Promise<'sent' | 'deduplicated'> {
    if (command.dedupeKey && this.queue.some((c) => c.dedupeKey === command.dedupeKey)) {
      return Promise.resolve('deduplicated');
    }
    if (this.queue.length >= this.options.maxQueueLength) {
      return Promise.reject(new Error('Fila de comandos cheia; aguarde a TV responder.'));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ ...command, resolve: () => resolve('sent'), reject });
      void this.drain();
    });
  }

  /** Descarta comandos pendentes (ex.: ao desconectar). */
  clear(reason: Error): void {
    const pending = this.queue;
    this.queue = [];
    pending.forEach((c) => c.reject(reason));
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const now = this.options.now ?? Date.now;
    const sleep =
      this.options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    try {
      while (this.queue.length > 0) {
        const wait = this.lastRunAt + this.options.minIntervalMs - now();
        if (wait > 0) await sleep(wait);
        const cmd = this.queue.shift();
        if (!cmd) break;
        this.lastRunAt = now();
        try {
          await cmd.run();
          cmd.resolve();
        } catch (e) {
          cmd.reject(e);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
