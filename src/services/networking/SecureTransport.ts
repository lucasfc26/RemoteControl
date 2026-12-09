/**
 * Porta de transporte TLS com certificado de cliente.
 * Implementações previstas:
 *  - iOS: módulo Swift (Network.framework) — Etapa 6
 *  - Node: `node:tls`, para o harness e testes de integração no Windows — Etapa 6
 *  - Mock: testes unitários
 */
export interface SecureTransportOptions {
  host: string;
  port: number;
  /** Referência (alias no Keychain) da identidade do cliente. */
  clientIdentityRef: string;
  /**
   * Impressão digital SHA-256 do certificado da TV fixado após o pareamento.
   * Ausente apenas durante o pareamento, quando a identidade da TV é provada
   * pelo código exibido na tela.
   */
  pinnedServerCertSha256?: string;
  timeoutMs: number;
}

export interface SecureTransport {
  connect(options: SecureTransportOptions): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  /** Certificado (DER) apresentado pela TV na conexão atual. */
  getPeerCertificate(): Uint8Array | undefined;
  onData(listener: (chunk: Uint8Array) => void): () => void;
  onClose(listener: (error?: Error) => void): () => void;
}
