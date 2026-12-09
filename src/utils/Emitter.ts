/** Emissor de eventos tipado e mínimo (sem dependência de Node). */
export class Emitter<Events extends Record<string, unknown[]>> {
  private listeners: { [K in keyof Events]?: Set<(...args: Events[K]) => void> } = {};

  on<K extends keyof Events>(event: K, listener: (...args: Events[K]) => void): () => void {
    const set = (this.listeners[event] ??= new Set());
    set.add(listener);
    return () => set.delete(listener);
  }

  emit<K extends keyof Events>(event: K, ...args: Events[K]): void {
    for (const l of [...(this.listeners[event] ?? [])]) {
      try {
        l(...args);
      } catch (e) {
        console.warn(`[Emitter] listener de "${String(event)}" falhou`, e);
      }
    }
  }

  clear(): void {
    this.listeners = {};
  }
}
