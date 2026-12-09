/**
 * Sessão de controle (porta 6466) já autenticada pelo certificado do cliente.
 *
 * Handshake observado (androidtvremote2 / androidtv-remote):
 *   TV → remote_configure(recursos, info da TV)   cliente → remote_configure(recursos, info do cliente)
 *   TV → remote_set_active                        cliente → remote_set_active(recursos)
 *   TV → remote_start(ligada?) / volume / app atual
 *   TV → ping a cada ~5 s                         cliente → pong com o mesmo valor
 */
import { ProtocolError } from '@/protocols/core/errors';
import type { SecureTransport, TransportError } from '@/services/networking/SecureTransport';
import { Emitter } from '@/utils/Emitter';
import { deferred, withTimeout, type Deferred } from '@/utils/async';

import { CLIENT_INFO, INACTIVITY_TIMEOUT_MS, REMOTE_PORT } from '../constants';
import { toProtocolError } from '../pairing/AndroidTVPairingSession';
import { MessageDeframer, frame } from '../proto/framing';
import {
  CLIENT_FEATURES,
  Feature,
  decodeRemoteMessage,
  encodeAppLinkLaunch,
  encodeImeBatchEdit,
  encodeKeyInject,
  encodePingResponse,
  encodeRemoteConfigure,
  encodeRemoteSetActive,
  type DecodedRemoteMessage,
  type KeyDirectionValue,
  type RemoteDeviceInfo,
} from '../proto/remoteMessages';

export type RemoteSessionEvents = {
  volume: [{ level: number; max: number; muted: boolean }];
  power: [boolean];
  currentApp: [string];
  closed: [ProtocolError | undefined];
};

export interface RemoteSessionOptions {
  host: string;
  port?: number;
  clientIdentityAlias: string;
  pinnedServerCertSha256: string;
  timeoutMs: number;
  inactivityTimeoutMs?: number;
  /**
   * Quanto esperar pelo remote_start depois do set_active. A TV só aplica
   * teclas depois de enviar remote_start; se ele não vier, segue mesmo assim.
   */
  startGraceMs?: number;
  /**
   * Espera adicional depois do remote_start. Na TCL 50P635 uma tecla enviada
   * imediatamente após o remote_start foi ignorada; com 250 ms ou mais, sempre
   * aplicada (teste real, 2026-12-09).
   */
  startSettleMs?: number;
}

const DEFAULT_START_GRACE_MS = 3000;
const DEFAULT_START_SETTLE_MS = 400;

export class AndroidTVRemoteSession {
  readonly events = new Emitter<RemoteSessionEvents>();
  private readonly deframer = new MessageDeframer();
  private ready?: Deferred<void>;
  private negotiated = 0;
  private info?: RemoteDeviceInfo;
  private ime?: { imeCounter: number; fieldCounter: number };
  private imeFromKeyInject = { ime: false, field: false };
  private open = false;
  private closing = false;
  private watchdog?: ReturnType<typeof setTimeout>;
  private startGrace?: ReturnType<typeof setTimeout>;
  private unsubscribers: (() => void)[] = [];

  constructor(
    private readonly transport: SecureTransport,
    private readonly options: RemoteSessionOptions,
  ) {}

  get deviceInfo(): RemoteDeviceInfo | undefined {
    return this.info;
  }

  get features(): number {
    return this.negotiated;
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Há um campo de texto ativo na TV (necessário para entrada de texto). */
  get hasActiveTextField(): boolean {
    return this.ime !== undefined;
  }

  async connect(): Promise<void> {
    this.ready = deferred<void>();
    this.unsubscribers.push(
      this.transport.onData((chunk) => this.handleData(chunk)),
      this.transport.onClose((error) => this.handleClose(error)),
    );
    try {
      // Marcado antes: a TV pode enviar remote_configure no mesmo instante do handshake.
      this.open = true;
      await this.transport.connect({
        host: this.options.host,
        port: this.options.port ?? REMOTE_PORT,
        clientIdentityAlias: this.options.clientIdentityAlias,
        pinnedServerCertSha256: this.options.pinnedServerCertSha256,
        timeoutMs: this.options.timeoutMs,
      });
      this.armWatchdog();
      await withTimeout(this.ready.promise, this.options.timeoutMs, 'configuração do controle');
    } catch (e) {
      const error = mapConnectError(e);
      await this.close(error);
      throw error;
    }
  }

  async sendKey(keyCode: number, direction: KeyDirectionValue): Promise<void> {
    this.requireFeature(Feature.KEY, 'teclas');
    await this.send(encodeKeyInject(keyCode, direction));
  }

  async sendAppLink(link: string): Promise<void> {
    this.requireFeature(Feature.APP_LINK, 'abrir apps');
    await this.send(encodeAppLinkLaunch(link));
  }

  async sendText(text: string): Promise<void> {
    this.requireFeature(Feature.IME, 'entrada de texto');
    if (!this.ime) {
      throw new ProtocolError(
        'Nenhum campo de texto está ativo na TV. Abra um campo de busca na TV e tente de novo.',
        'UNSUPPORTED_COMMAND',
      );
    }
    await this.send(encodeImeBatchEdit(this.ime.imeCounter, this.ime.fieldCounter, text));
  }

  async close(error?: ProtocolError): Promise<void> {
    if (this.closing) return;
    this.closing = true;
    this.open = false;
    if (this.watchdog) clearTimeout(this.watchdog);
    if (this.startGrace) clearTimeout(this.startGrace);
    this.ready?.reject(error ?? new ProtocolError('Conexão encerrada.', 'NOT_CONNECTED'));
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    await this.transport.close().catch(() => undefined);
    this.events.emit('closed', error);
    this.events.clear();
  }

  private requireFeature(feature: number, label: string): void {
    if (!this.open) throw new ProtocolError('Não conectado à TV.', 'NOT_CONNECTED');
    if ((this.negotiated & feature) === 0) {
      throw new ProtocolError(`A TV não oferece o recurso: ${label}.`, 'UNSUPPORTED_COMMAND');
    }
  }

  private async send(message: Uint8Array): Promise<void> {
    if (!this.open) throw new ProtocolError('Não conectado à TV.', 'NOT_CONNECTED');
    await this.transport.write(frame(message));
  }

  private armWatchdog(): void {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      void this.close(new ProtocolError('A TV parou de responder.', 'TIMEOUT'));
    }, this.options.inactivityTimeoutMs ?? INACTIVITY_TIMEOUT_MS);
  }

  private handleData(chunk: Uint8Array): void {
    this.armWatchdog();
    let messages: Uint8Array[];
    try {
      messages = this.deframer.push(chunk);
    } catch (e) {
      void this.close(toProtocolError(e));
      return;
    }
    for (const bytes of messages) {
      let msg: DecodedRemoteMessage;
      try {
        msg = decodeRemoteMessage(bytes);
      } catch {
        continue; // mensagem desconhecida/corrompida não derruba a sessão
      }
      void this.handleMessage(msg).catch((e: unknown) => this.close(toProtocolError(e)));
    }
  }

  private async handleMessage(msg: DecodedRemoteMessage): Promise<void> {
    switch (msg.kind) {
      case 'configure':
        this.info = msg.deviceInfo;
        this.negotiated = msg.features & CLIENT_FEATURES;
        await this.send(
          encodeRemoteConfigure(this.negotiated, {
            model: CLIENT_INFO.model,
            vendor: CLIENT_INFO.vendor,
            packageName: CLIENT_INFO.packageName,
            appVersion: CLIENT_INFO.appVersion,
          }),
        );
        break;
      case 'setActive':
        await this.send(encodeRemoteSetActive(this.negotiated));
        // Como no androidtvremote2, o controle só fica pronto no remote_start:
        // teclas enviadas antes dele podem ser descartadas pela TV.
        if (!this.startGrace)
          this.startGrace = setTimeout(
            () => this.ready?.resolve(),
            this.options.startGraceMs ?? DEFAULT_START_GRACE_MS,
          );
        break;
      case 'pingRequest':
        await this.send(encodePingResponse(msg.val1));
        break;
      case 'start':
        this.events.emit('power', msg.started);
        if (this.startGrace) clearTimeout(this.startGrace);
        if (this.ready) {
          const ready = this.ready;
          this.startGrace = setTimeout(
            () => ready.resolve(),
            this.options.startSettleMs ?? DEFAULT_START_SETTLE_MS,
          );
        }
        break;
      case 'volume':
        this.events.emit('volume', { level: msg.level, max: msg.max, muted: msg.muted });
        break;
      case 'imeKeyInject':
        // Contadores do campo focado vêm daqui (preferidos aos do batch_edit).
        if (msg.appPackage) this.events.emit('currentApp', msg.appPackage);
        this.ime = { imeCounter: msg.imeCounter, fieldCounter: msg.fieldCounter };
        this.imeFromKeyInject = { ime: msg.imeCounter !== 0, field: msg.fieldCounter !== 0 };
        break;
      case 'imeShowRequest':
        if (msg.fieldCounter !== undefined) {
          this.ime = { imeCounter: this.ime?.imeCounter ?? 0, fieldCounter: msg.fieldCounter };
          this.imeFromKeyInject = { ime: this.imeFromKeyInject.ime, field: true };
        }
        break;
      case 'imeBatchEdit':
        this.ime = {
          imeCounter: this.imeFromKeyInject.ime ? (this.ime?.imeCounter ?? 0) : msg.imeCounter,
          fieldCounter: this.imeFromKeyInject.field
            ? (this.ime?.fieldCounter ?? 0)
            : msg.fieldCounter,
        };
        break;
      case 'error':
        console.warn('[AndroidTV] a TV informou erro em uma mensagem enviada');
        break;
      default:
        break;
    }
  }

  private handleClose(error?: TransportError): void {
    if (this.closing) return;
    void this.close(
      error ? mapConnectError(error) : new ProtocolError('A TV encerrou a conexão.', 'NETWORK'),
    );
  }
}

/**
 * A TV recusa o handshake TLS quando não reconhece o certificado do cliente
 * (não pareado ou pareamento apagado). Tratado como "pareamento necessário".
 */
function mapConnectError(e: unknown): ProtocolError {
  if (e && typeof e === 'object' && (e as { name?: string }).name === 'TransportError') {
    const code = (e as TransportError).code;
    if (code === 'TLS' || code === 'RESET') {
      return new ProtocolError(
        'A TV não reconhece este aparelho. É preciso parear.',
        'PAIRING_REQUIRED',
        {
          cause: e,
        },
      );
    }
  }
  return toProtocolError(e);
}
