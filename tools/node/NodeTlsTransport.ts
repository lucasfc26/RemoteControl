/**
 * Transporte TLS para Node (Windows/macOS), usado pelo harness e pelos testes
 * de integração reais. Não faz parte do app iOS.
 *
 * Segurança: a TV usa certificado autoassinado, então não há cadeia de CA.
 * A verificação é feita por fixação (pinning) do SHA-256 do certificado após
 * o pareamento. Sem pin (somente no pareamento), a autenticidade da TV é
 * provada pelo código exibido na tela.
 */
import { createHash } from 'crypto';
import * as tls from 'tls';

import {
  TransportError,
  type SecureTransport,
  type SecureTransportOptions,
  type TransportErrorCode,
} from '@/services/networking/SecureTransport';

export interface PemIdentity {
  keyPem: string;
  certPem: string;
}

export class NodeTlsTransport implements SecureTransport {
  private socket?: tls.TLSSocket;
  private peerCert?: Uint8Array;
  private dataListeners = new Set<(c: Uint8Array) => void>();
  private closeListeners = new Set<(e?: TransportError) => void>();
  private closed = false;
  private lastError?: TransportError;

  constructor(private readonly resolveIdentity: (alias: string) => Promise<PemIdentity>) {}

  async connect(options: SecureTransportOptions): Promise<void> {
    const identity = await this.resolveIdentity(options.clientIdentityAlias);
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (e: TransportError) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(e);
      };
      const socket = tls.connect({
        host: options.host,
        port: options.port,
        key: identity.keyPem,
        cert: identity.certPem,
        minVersion: 'TLSv1.2',
        // Cadeia de CA não se aplica (autoassinado); a verificação é o pin abaixo.
        rejectUnauthorized: false,
        // A TV é acessada por IP; SNI com IP não é permitido.
        servername: '',
      });
      this.socket = socket;
      const timer = setTimeout(
        () => fail(new TransportError('Tempo esgotado ao conectar.', 'TIMEOUT')),
        options.timeoutMs,
      );

      socket.once('secureConnect', () => {
        clearTimeout(timer);
        const raw = socket.getPeerCertificate(true)?.raw;
        if (!raw) return fail(new TransportError('A TV não apresentou certificado.', 'TLS'));
        this.peerCert = new Uint8Array(raw);
        if (options.pinnedServerCertSha256) {
          const actual = createHash('sha256').update(raw).digest('hex');
          if (actual !== options.pinnedServerCertSha256.toLowerCase()) {
            return fail(
              new TransportError('Certificado da TV diferente do fixado.', 'CERT_MISMATCH'),
            );
          }
        }
        settled = true;
        resolve();
      });
      socket.on('data', (chunk: Buffer) =>
        this.dataListeners.forEach((l) => l(new Uint8Array(chunk))),
      );
      socket.on('error', (err: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        const te = mapNodeError(err, settled);
        this.lastError = te;
        fail(te);
      });
      socket.on('close', () => {
        clearTimeout(timer);
        if (!settled)
          fail(new TransportError('A TV encerrou a conexão durante o handshake.', 'TLS'));
        this.finish(this.lastError);
      });
    });
  }

  async write(data: Uint8Array): Promise<void> {
    const socket = this.socket;
    if (!socket || this.closed || socket.destroyed)
      throw new TransportError('Conexão fechada.', 'CLOSED');
    await new Promise<void>((resolve, reject) =>
      socket.write(data, (err) =>
        err ? reject(mapNodeError(err as NodeJS.ErrnoException, true)) : resolve(),
      ),
    );
  }

  async close(): Promise<void> {
    this.socket?.end();
    this.socket?.destroy();
    this.finish();
  }

  getPeerCertificate(): Uint8Array | undefined {
    return this.peerCert;
  }

  onData(listener: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onClose(listener: (error?: TransportError) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  private finish(error?: TransportError): void {
    if (this.closed) return;
    this.closed = true;
    this.closeListeners.forEach((l) => l(error));
  }
}

function mapNodeError(err: NodeJS.ErrnoException, afterHandshake: boolean): TransportError {
  const byCode: Record<string, TransportErrorCode> = {
    ECONNREFUSED: 'REFUSED',
    ECONNRESET: afterHandshake ? 'RESET' : 'TLS',
    EPIPE: 'RESET',
    ETIMEDOUT: 'TIMEOUT',
    EHOSTUNREACH: 'UNREACHABLE',
    ENETUNREACH: 'UNREACHABLE',
    EHOSTDOWN: 'UNREACHABLE',
  };
  const code: TransportErrorCode =
    byCode[err.code ?? ''] ??
    (/SSL|TLS|certificate|alert/i.test(`${err.code} ${err.message}`) ? 'TLS' : 'UNKNOWN');
  return new TransportError(`${err.code ?? ''} ${err.message}`.trim(), code);
}
