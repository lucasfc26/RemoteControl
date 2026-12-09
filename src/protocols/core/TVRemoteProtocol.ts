import type { KeyPressAction, RemoteKey } from './RemoteKey';
import type { TVCapabilities } from './TVCapabilities';
import type { ConnectionState, TVDeviceInfo } from './TVDevice';

/** Contrato comum a todos os fabricantes. */
export interface TVRemoteProtocol {
  readonly id: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  sendKey(key: RemoteKey, action?: KeyPressAction): Promise<void>;
  getDeviceInfo(): Promise<TVDeviceInfo>;
  getCapabilities(): TVCapabilities;
  onStateChange(listener: (state: ConnectionState, error?: Error) => void): () => void;
}

// ---- Recursos opcionais (Interface Segregation) ----

export interface VolumeState {
  level: number;
  max: number;
  muted: boolean;
}

export interface VolumeControl {
  getVolume(): VolumeState | undefined;
  onVolumeChange(listener: (state: VolumeState) => void): () => void;
}

export interface TextInput {
  sendText(text: string): Promise<void>;
}

export interface ApplicationLauncher {
  launchApp(deepLink: string): Promise<void>;
}

export interface PowerControl {
  isPoweredOn(): boolean | undefined;
  onPowerChange(listener: (on: boolean) => void): () => void;
}

/** Protocolos que exigem pareamento com código exibido na TV. */
export interface PairableProtocol {
  startPairing(): Promise<void>;
  submitPairingCode(code: string): Promise<void>;
  cancelPairing(): Promise<void>;
  isPaired(): Promise<boolean>;
}

// ---- Type guards ----

export function hasVolumeControl(p: TVRemoteProtocol): p is TVRemoteProtocol & VolumeControl {
  return typeof (p as Partial<VolumeControl>).getVolume === 'function';
}

export function hasTextInput(p: TVRemoteProtocol): p is TVRemoteProtocol & TextInput {
  return typeof (p as Partial<TextInput>).sendText === 'function';
}

export function hasAppLauncher(p: TVRemoteProtocol): p is TVRemoteProtocol & ApplicationLauncher {
  return typeof (p as Partial<ApplicationLauncher>).launchApp === 'function';
}

export function hasPowerControl(p: TVRemoteProtocol): p is TVRemoteProtocol & PowerControl {
  return typeof (p as Partial<PowerControl>).isPoweredOn === 'function';
}

export function isPairable(p: TVRemoteProtocol): p is TVRemoteProtocol & PairableProtocol {
  return typeof (p as Partial<PairableProtocol>).startPairing === 'function';
}
