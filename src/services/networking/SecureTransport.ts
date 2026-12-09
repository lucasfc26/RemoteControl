/**
 * Porta de transporte TLS com certificado de cliente.
 * Implementações:
 *  - iOS: módulo Swift (Network.framework) — `modules/smart-remote-native`
 *  - Node: `node:tls`, para o harness e testes no Windows — `tools/node`
 *  - Mocks: testes unitários
 */
export interface SecureTransportOptions {
  host: string;
  port: number;
  /** Alias da identidade do cliente (Keychain no iOS). */
  clientIdentityAlias: string;
  /**
   * SHA-256 (hex minúsculo) do certificado DER da TV fixado após o pareamento.
   * Quando presente, a conexão é recusada se o certificado for diferente.
   * Ausente apenas no pareamento: a identidade da TV é então provada pelo
   * código exibido na tela (ver pairingSecret.ts).
   */
  pinnedServerCertSha256?: string;
  timeoutMs: number;
}

export type TransportErrorCode =
  | 'TIMEOUT'
  | 'REFUSED'
  | 'RESET'
  | 'TLS'
  | 'CERT_MISMATCH'
  | 'LOCAL_NETWORK_DENIED'
  | 'UNREACHABLE'
  | 'CLOSED'
  | 'UNKNOWN';

export class TransportError extends Error {
  constructor(
    message: string,
    public readonly code: TransportErrorCode,
  ) {
    super(message);
    this.name = 'TransportError';
  }
}

export interface SecureTransport {
  connect(options: SecureTransportOptions): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  /** Certificado DER apresentado pela TV na conexão atual. */
  getPeerCertificate(): Uint8Array | undefined;
  onData(listener: (chunk: Uint8Array) => void): () => void;
  /** Chamado uma única vez quando a conexão termina (com erro, se anormal). */
  onClose(listener: (error?: TransportError) => void): () => void;
}

export type SecureTransportFactory = () => SecureTransport;
