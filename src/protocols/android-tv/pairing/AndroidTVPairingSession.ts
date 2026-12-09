/**
 * Fluxo de pareamento (porta 6467):
 *   cliente → PairingRequest      TV → PairingRequestAck
 *   cliente → PairingOption       TV → PairingOption
 *   cliente → PairingConfiguration TV → PairingConfigurationAck  (código aparece na TV)
 *   cliente → PairingSecret       TV → PairingSecretAck          (pareado)
 */
import { ProtocolError } from '@/protocols/core/errors';
import type { SecureTransport, TransportError } from '@/services/networking/SecureTransport';
import type { ClientIdentity } from '@/services/security/ClientIdentityService';
import { deferred, withTimeout, type Deferred } from '@/utils/async';

import { CLIENT_INFO, PAIRING_PORT } from '../constants';
import { computePairingSecret, sha256Hex } from '../crypto/pairingSecret';
import { rsaPublicKeyFromCertificate } from '../crypto/x509';
import { MessageDeframer, frame } from '../proto/framing';
import {
  PairingStatus,
  decodePairingMessage,
  encodePairingConfiguration,
  encodePairingOption,
  encodePairingRequest,
  encodePairingSecret,
  type DecodedPairingMessage,
} from '../proto/pairingMessages';

export type PairingPhase =
  | 'idle'
  | 'connecting'
  | 'negotiating'
  | 'awaiting-code'
  | 'verifying'
  | 'paired'
  | 'failed'
  | 'cancelled';

export interface PairingResult {
  /** Impressão digital SHA-256 do certificado da TV, para fixação. */
  serverCertSha256: string;
  serverName?: string;
}

export interface PairingSessionOptions {
  host: string;
  port?: number;
  timeoutMs: number;
  /** Tempo que o usuário tem para digitar o código. */
  codeTimeoutMs?: number;
}

export class AndroidTVPairingSession {
  private phase: PairingPhase = 'idle';
  private readonly deframer = new MessageDeframer();
  private codeShown?: Deferred<void>;
  private secretAck?: Deferred<void>;
  private serverName?: string;
  private unsubscribers: (() => void)[] = [];

  constructor(
    private readonly transport: SecureTransport,
    private readonly identity: ClientIdentity,
    private readonly options: PairingSessionOptions,
    private readonly onPhase?: (phase: PairingPhase) => void,
  ) {}

  get currentPhase(): PairingPhase {
    return this.phase;
  }

  /** Conecta e negocia até a TV exibir o código. */
  async start(): Promise<void> {
    this.setPhase('connecting');
    this.codeShown = deferred<void>();
    this.unsubscribers.push(
      this.transport.onData((chunk) => this.handleData(chunk)),
      this.transport.onClose((error) => this.handleClose(error)),
    );
    try {
      await this.transport.connect({
        host: this.options.host,
        port: this.options.port ?? PAIRING_PORT,
        clientIdentityAlias: this.identity.alias,
        timeoutMs: this.options.timeoutMs,
      });
      this.setPhase('negotiating');
      await this.send(encodePairingRequest(CLIENT_INFO.serviceName, CLIENT_INFO.clientName));
      await withTimeout(this.codeShown.promise, this.options.timeoutMs, 'negociação do pareamento');
      this.setPhase('awaiting-code');
    } catch (e) {
      await this.fail();
      throw toProtocolError(e);
    }
  }

  /**
   * Envia o código mostrado na TV. Um código digitado errado (soma de
   * verificação) é recusado localmente, sem encerrar a sessão, para nova tentativa.
   */
  async submitCode(code: string): Promise<PairingResult> {
    if (this.phase !== 'awaiting-code') {
      throw new ProtocolError('O pareamento não está aguardando código.', 'PAIRING_REQUIRED');
    }
    const serverCert = this.transport.getPeerCertificate();
    if (!serverCert) {
      await this.fail();
      throw new ProtocolError('A TV não apresentou certificado.', 'NETWORK');
    }
    const result = computePairingSecret(
      this.identity.publicKey,
      rsaPublicKeyFromCertificate(serverCert),
      code,
    );
    if (!result.ok) {
      throw new ProtocolError(
        result.reason === 'INVALID_FORMAT'
          ? 'O código tem 6 caracteres (0-9, A-F).'
          : 'Código incorreto. Confira o código exibido na TV.',
        'INVALID_PAIRING_CODE',
      );
    }
    this.setPhase('verifying');
    this.secretAck = deferred<void>();
    try {
      await this.send(encodePairingSecret(result.secret));
      await withTimeout(
        this.secretAck.promise,
        this.options.timeoutMs,
        'confirmação do pareamento',
      );
    } catch (e) {
      await this.fail();
      throw toProtocolError(e);
    }
    this.setPhase('paired');
    await this.dispose();
    return { serverCertSha256: sha256Hex(serverCert), serverName: this.serverName };
  }

  async cancel(): Promise<void> {
    if (this.phase === 'paired') return;
    this.setPhase('cancelled');
    this.codeShown?.reject(new ProtocolError('Pareamento cancelado.', 'PAIRING_REJECTED'));
    this.secretAck?.reject(new ProtocolError('Pareamento cancelado.', 'PAIRING_REJECTED'));
    await this.dispose();
  }

  private async send(message: Uint8Array): Promise<void> {
    await this.transport.write(frame(message));
  }

  private handleData(chunk: Uint8Array): void {
    let messages: Uint8Array[];
    try {
      messages = this.deframer.push(chunk);
    } catch (e) {
      this.rejectAll(toProtocolError(e));
      return;
    }
    for (const bytes of messages) {
      let msg: DecodedPairingMessage;
      try {
        msg = decodePairingMessage(bytes);
      } catch (e) {
        this.rejectAll(toProtocolError(e));
        return;
      }
      void this.handleMessage(msg);
    }
  }

  private async handleMessage(msg: DecodedPairingMessage): Promise<void> {
    if (msg.status !== PairingStatus.OK) {
      const code =
        msg.status === PairingStatus.BAD_SECRET ? 'INVALID_PAIRING_CODE' : 'PAIRING_REJECTED';
      this.rejectAll(
        new ProtocolError(
          code === 'INVALID_PAIRING_CODE'
            ? 'A TV recusou o código.'
            : `A TV recusou o pareamento (status ${msg.status}).`,
          code,
        ),
      );
      return;
    }
    try {
      switch (msg.kind) {
        case 'pairingRequestAck':
          this.serverName = msg.serverName;
          await this.send(encodePairingOption());
          break;
        case 'pairingOption':
          await this.send(encodePairingConfiguration());
          break;
        case 'pairingConfigurationAck':
          this.codeShown?.resolve();
          break;
        case 'pairingSecretAck':
          this.secretAck?.resolve();
          break;
        default:
          break;
      }
    } catch (e) {
      this.rejectAll(toProtocolError(e));
    }
  }

  private handleClose(error?: TransportError): void {
    if (this.phase === 'paired' || this.phase === 'cancelled') return;
    this.rejectAll(
      error
        ? toProtocolError(error)
        : new ProtocolError('A TV encerrou o pareamento.', 'PAIRING_REJECTED'),
    );
  }

  private rejectAll(error: ProtocolError): void {
    this.codeShown?.reject(error);
    this.secretAck?.reject(error);
  }

  private async fail(): Promise<void> {
    this.setPhase('failed');
    await this.dispose();
  }

  private async dispose(): Promise<void> {
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    await this.transport.close().catch(() => undefined);
  }

  private setPhase(phase: PairingPhase): void {
    this.phase = phase;
    this.onPhase?.(phase);
  }
}

export function toProtocolError(e: unknown): ProtocolError {
  if (e instanceof ProtocolError) return e;
  if (
    e &&
    typeof e === 'object' &&
    'code' in e &&
    (e as { name?: string }).name === 'TransportError'
  ) {
    const te = e as TransportError;
    switch (te.code) {
      case 'TIMEOUT':
        return new ProtocolError('A TV não respondeu a tempo.', 'TIMEOUT', { cause: te });
      case 'CERT_MISMATCH':
        return new ProtocolError(
          'O certificado da TV mudou desde o pareamento. Pareie novamente para confirmar.',
          'CERTIFICATE_MISMATCH',
          { cause: te },
        );
      case 'LOCAL_NETWORK_DENIED':
        return new ProtocolError(
          'Permissão de Rede Local negada. Ative em Ajustes > Privacidade e Segurança > Rede Local.',
          'LOCAL_NETWORK_DENIED',
          { cause: te },
        );
      default:
        return new ProtocolError(te.message, 'NETWORK', { cause: te });
    }
  }
  return new ProtocolError(e instanceof Error ? e.message : String(e), 'NETWORK', { cause: e });
}
