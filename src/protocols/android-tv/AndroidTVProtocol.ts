import { NETWORK_DEFAULTS } from '@/constants/network';
import {
  REMOTE_KEYS,
  type ApplicationLauncher,
  type ConnectionState,
  type KeyPressAction,
  type PairableProtocol,
  type PowerControl,
  type RemoteKey,
  type TVCapabilities,
  type TVDevice,
  type TVDeviceInfo,
  type TVRemoteProtocol,
  type TextInput,
  type VolumeControl,
  type VolumeState,
  NO_CAPABILITIES,
} from '@/protocols/core';
import { ProtocolError } from '@/protocols/core/errors';
import type { SecureTransportFactory } from '@/services/networking/SecureTransport';
import type { ClientIdentityService } from '@/services/security/ClientIdentityService';
import type { SecretStore } from '@/services/security/ports';
import { CommandQueue } from '@/utils/CommandQueue';
import { Emitter } from '@/utils/Emitter';
import { backoffDelay, delay } from '@/utils/async';

import { PAIRING_PORT, REMOTE_PORT } from './constants';
import { ANDROID_KEYCODES } from './keymap';
import { AndroidTVPairingSession, type PairingPhase } from './pairing/AndroidTVPairingSession';
import { Feature, KeyDirection } from './proto/remoteMessages';
import { AndroidTVRemoteSession } from './remote/AndroidTVRemoteSession';

export const pinKey = (deviceId: string) => `android-tv.pin.${deviceId}`;

export interface AndroidTVProtocolDeps {
  transportFactory: SecureTransportFactory;
  identity: ClientIdentityService;
  secrets: SecretStore;
  settings?: Partial<{
    connectTimeoutMs: number;
    minKeyIntervalMs: number;
    autoReconnect: boolean;
    maxReconnectAttempts: number;
    reconnectBaseDelayMs: number;
    reconnectMaxDelayMs: number;
    pairingPort: number;
    remotePort: number;
  }>;
}

type Events = {
  state: [ConnectionState, Error | undefined];
  volume: [VolumeState];
  power: [boolean];
  pairing: [PairingPhase];
};

/**
 * Adaptador Android TV / Google TV (Android TV Remote Protocol v2).
 * Inclui reconexão automática com atraso exponencial, fila de comandos com
 * limitação de frequência e detecção de desconexão por inatividade.
 */
export class AndroidTVProtocol
  implements
    TVRemoteProtocol,
    VolumeControl,
    PowerControl,
    TextInput,
    ApplicationLauncher,
    PairableProtocol
{
  readonly id = 'android-tv-remote-v2';
  private readonly events = new Emitter<Events>();
  private session?: AndroidTVRemoteSession;
  private pairingSession?: AndroidTVPairingSession;
  private state: ConnectionState = 'disconnected';
  private volume?: VolumeState;
  private powered?: boolean;
  private userDisconnected = false;
  private connecting?: Promise<void>;
  private readonly queue: CommandQueue;
  private readonly settings: Required<NonNullable<AndroidTVProtocolDeps['settings']>>;

  constructor(
    private readonly device: Pick<TVDevice, 'id' | 'host' | 'manufacturer'>,
    private readonly deps: AndroidTVProtocolDeps,
  ) {
    this.settings = {
      connectTimeoutMs: NETWORK_DEFAULTS.connectTimeoutMs,
      minKeyIntervalMs: NETWORK_DEFAULTS.minKeyIntervalMs,
      autoReconnect: true,
      maxReconnectAttempts: 5,
      reconnectBaseDelayMs: NETWORK_DEFAULTS.reconnectBaseDelayMs,
      reconnectMaxDelayMs: NETWORK_DEFAULTS.reconnectMaxDelayMs,
      pairingPort: PAIRING_PORT,
      remotePort: REMOTE_PORT,
      ...deps.settings,
    };
    this.queue = new CommandQueue({
      minIntervalMs: this.settings.minKeyIntervalMs,
      maxQueueLength: 20,
    });
  }

  // ---------- TVRemoteProtocol ----------

  isConnected(): boolean {
    return this.state === 'connected' && (this.session?.isOpen ?? false);
  }

  getState(): ConnectionState {
    return this.state;
  }

  onStateChange(listener: (state: ConnectionState, error?: Error) => void): () => void {
    return this.events.on('state', listener);
  }

  async connect(): Promise<void> {
    this.userDisconnected = false;
    if (this.isConnected()) return;
    this.connecting ??= this.openSession(false).finally(() => {
      this.connecting = undefined;
    });
    return this.connecting;
  }

  async disconnect(): Promise<void> {
    this.userDisconnected = true;
    this.queue.clear(new ProtocolError('Desconectado.', 'NOT_CONNECTED'));
    const session = this.session;
    this.session = undefined;
    await session?.close();
    await this.pairingSession?.cancel();
    this.pairingSession = undefined;
    this.setState('disconnected');
  }

  async sendKey(key: RemoteKey, action: KeyPressAction = 'SHORT'): Promise<void> {
    const session = this.requireSession();
    const code = ANDROID_KEYCODES[key];
    const direction =
      action === 'LONG_START'
        ? KeyDirection.START_LONG
        : action === 'LONG_END'
          ? KeyDirection.END_LONG
          : KeyDirection.SHORT;
    await this.queue.enqueue({
      // Início/fim de long press nunca são descartados para não deixar tecla "presa".
      dedupeKey: action === 'SHORT' ? `SHORT:${key}` : undefined,
      run: () => session.sendKey(code, direction),
    });
  }

  async getDeviceInfo(): Promise<TVDeviceInfo> {
    const info = this.session?.deviceInfo;
    return {
      manufacturer: info?.vendor || this.device.manufacturer,
      model: info?.model,
      softwareVersion: info?.appVersion,
      platform: 'google-tv',
    };
  }

  getCapabilities(): TVCapabilities {
    const features = this.session?.features ?? 0;
    if (!this.isConnected()) return NO_CAPABILITIES;
    const keys = features & Feature.KEY ? new Set<RemoteKey>(REMOTE_KEYS) : new Set<RemoteKey>();
    const isTcl = /tcl/i.test(this.session?.deviceInfo?.vendor ?? this.device.manufacturer ?? '');
    return {
      keys,
      longPress: (features & Feature.KEY) !== 0,
      textInput: (features & Feature.IME) !== 0,
      appLaunch: (features & Feature.APP_LINK) !== 0,
      volumeState: (features & Feature.VOLUME) !== 0,
      powerState: (features & Feature.POWER) !== 0,
      // HA: TVs TCL só ligam pela rede com "Screenless service" ativado.
      powerOnFromStandby: isTcl ? 'requires-tv-setting' : 'unknown',
    };
  }

  // ---------- Recursos opcionais ----------

  getVolume(): VolumeState | undefined {
    return this.volume;
  }

  onVolumeChange(listener: (state: VolumeState) => void): () => void {
    return this.events.on('volume', listener);
  }

  isPoweredOn(): boolean | undefined {
    return this.powered;
  }

  onPowerChange(listener: (on: boolean) => void): () => void {
    return this.events.on('power', listener);
  }

  async sendText(text: string): Promise<void> {
    const session = this.requireSession();
    await this.queue.enqueue({ run: () => session.sendText(text) });
  }

  async launchApp(deepLink: string): Promise<void> {
    const session = this.requireSession();
    await this.queue.enqueue({ run: () => session.sendAppLink(deepLink) });
  }

  // ---------- Pareamento ----------

  async isPaired(): Promise<boolean> {
    return (await this.deps.secrets.get(pinKey(this.device.id))) !== undefined;
  }

  onPairingPhase(listener: (phase: PairingPhase) => void): () => void {
    return this.events.on('pairing', listener);
  }

  async startPairing(): Promise<void> {
    await this.pairingSession?.cancel();
    const identity = await this.deps.identity.ensure();
    this.setState('pairing');
    this.pairingSession = new AndroidTVPairingSession(
      this.deps.transportFactory(),
      identity,
      {
        host: this.device.host,
        port: this.settings.pairingPort,
        timeoutMs: this.settings.connectTimeoutMs,
      },
      (phase) => this.events.emit('pairing', phase),
    );
    try {
      await this.pairingSession.start();
    } catch (e) {
      this.pairingSession = undefined;
      this.setState('pairing-required', e as Error);
      throw e;
    }
  }

  async submitPairingCode(code: string): Promise<void> {
    if (!this.pairingSession)
      throw new ProtocolError('Inicie o pareamento primeiro.', 'PAIRING_REQUIRED');
    const result = await this.pairingSession.submitCode(code);
    this.pairingSession = undefined;
    await this.deps.secrets.set(pinKey(this.device.id), result.serverCertSha256);
    this.setState('disconnected');
  }

  async cancelPairing(): Promise<void> {
    await this.pairingSession?.cancel();
    this.pairingSession = undefined;
    this.setState('pairing-required');
  }

  /** Esquece o certificado fixado desta TV (exige novo pareamento). */
  async forgetPairing(): Promise<void> {
    await this.disconnect();
    await this.deps.secrets.remove(pinKey(this.device.id));
  }

  // ---------- Interno ----------

  private requireSession(): AndroidTVRemoteSession {
    if (!this.session || !this.isConnected()) {
      throw new ProtocolError('Não conectado à TV.', 'NOT_CONNECTED');
    }
    return this.session;
  }

  private async openSession(isReconnect: boolean): Promise<void> {
    const pin = await this.deps.secrets.get(pinKey(this.device.id));
    if (!pin) {
      this.setState('pairing-required');
      throw new ProtocolError('Esta TV ainda não foi pareada.', 'PAIRING_REQUIRED');
    }
    const identity = await this.deps.identity.ensure();
    this.setState(isReconnect ? 'reconnecting' : 'connecting');
    const session = new AndroidTVRemoteSession(this.deps.transportFactory(), {
      host: this.device.host,
      port: this.settings.remotePort,
      clientIdentityAlias: identity.alias,
      pinnedServerCertSha256: pin,
      timeoutMs: this.settings.connectTimeoutMs,
    });
    session.events.on('volume', (v) => {
      this.volume = v;
      this.events.emit('volume', v);
    });
    session.events.on('power', (on) => {
      this.powered = on;
      this.events.emit('power', on);
    });
    session.events.on('closed', (error) => {
      if (this.session !== session) return;
      this.session = undefined;
      this.queue.clear(new ProtocolError('Conexão perdida.', 'NOT_CONNECTED'));
      if (this.userDisconnected) return;
      if (error?.code === 'PAIRING_REQUIRED' || error?.code === 'CERTIFICATE_MISMATCH') {
        this.setState(error.code === 'PAIRING_REQUIRED' ? 'pairing-required' : 'error', error);
        return;
      }
      void this.reconnectLoop(error);
    });
    try {
      await session.connect();
    } catch (e) {
      const error = e as ProtocolError;
      if (error.code === 'PAIRING_REQUIRED') this.setState('pairing-required', error);
      else if (!isReconnect) this.setState('error', error);
      throw error;
    }
    this.session = session;
    this.setState('connected');
  }

  private async reconnectLoop(lastError?: Error): Promise<void> {
    if (!this.settings.autoReconnect) {
      this.setState('error', lastError);
      return;
    }
    for (let attempt = 1; attempt <= this.settings.maxReconnectAttempts; attempt++) {
      if (this.userDisconnected) return;
      this.setState('reconnecting', lastError);
      await delay(
        backoffDelay(
          attempt,
          this.settings.reconnectBaseDelayMs,
          this.settings.reconnectMaxDelayMs,
        ),
      );
      if (this.userDisconnected) return;
      try {
        await this.openSession(true);
        return;
      } catch (e) {
        lastError = e as Error;
        if (
          (e as ProtocolError).code === 'PAIRING_REQUIRED' ||
          (e as ProtocolError).code === 'CERTIFICATE_MISMATCH'
        ) {
          this.setState(
            (e as ProtocolError).code === 'PAIRING_REQUIRED' ? 'pairing-required' : 'error',
            lastError,
          );
          return;
        }
      }
    }
    this.setState('error', lastError);
  }

  private setState(state: ConnectionState, error?: Error): void {
    if (this.state === state && !error) return;
    this.state = state;
    this.events.emit('state', state, error);
  }
}
