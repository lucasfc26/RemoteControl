import {
  TransportError,
  type SecureTransport,
  type SecureTransportOptions,
} from '@/services/networking/SecureTransport';

/**
 * Transporte em memória para testes. O "lado TV" é um callback que recebe os
 * bytes escritos pelo app e pode responder com `deliver`.
 * NÃO é usado pelo app: serve só para testar a lógica no Windows.
 */
export class MockTransport implements SecureTransport {
  connected = false;
  lastOptions?: SecureTransportOptions;
  written: Uint8Array[] = [];
  private dataListeners = new Set<(c: Uint8Array) => void>();
  private closeListeners = new Set<(e?: TransportError) => void>();
  private closed = false;

  constructor(
    private readonly behavior: {
      peerCertificate?: Uint8Array;
      connectError?: TransportError;
      onConnect?: (t: MockTransport, o: SecureTransportOptions) => void;
      onWrite?: (t: MockTransport, data: Uint8Array) => void;
    } = {},
  ) {}

  async connect(options: SecureTransportOptions): Promise<void> {
    this.lastOptions = options;
    if (this.behavior.connectError) throw this.behavior.connectError;
    this.connected = true;
    // Entrega assíncrona, como numa rede real.
    queueMicrotask(() => this.behavior.onConnect?.(this, options));
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.connected) throw new TransportError('fechado', 'CLOSED');
    this.written.push(data);
    queueMicrotask(() => this.behavior.onWrite?.(this, data));
  }

  async close(): Promise<void> {
    this.finish();
  }

  getPeerCertificate(): Uint8Array | undefined {
    return this.behavior.peerCertificate;
  }

  onData(listener: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onClose(listener: (error?: TransportError) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  /** Simula bytes vindos da TV. */
  deliver(bytes: Uint8Array): void {
    this.dataListeners.forEach((l) => l(bytes));
  }

  /** Simula a TV/rede encerrando a conexão. */
  drop(error?: TransportError): void {
    this.finish(error);
  }

  private finish(error?: TransportError): void {
    if (this.closed) return;
    this.closed = true;
    this.connected = false;
    this.closeListeners.forEach((l) => l(error));
  }
}
