import type { RemoteKey } from './RemoteKey';

/**
 * O que a TV conectada realmente suporta. Preenchido pelo adaptador de
 * protocolo a partir do que a TV declara e do que foi validado no modelo.
 * A interface só habilita controles presentes aqui.
 */
export interface TVCapabilities {
  keys: ReadonlySet<RemoteKey>;
  /** Suporta pressionar e segurar (início/fim de long press). */
  longPress: boolean;
  textInput: boolean;
  appLaunch: boolean;
  /** A TV informa nível de volume / mudo. */
  volumeState: boolean;
  /** A TV informa se está ligada. */
  powerState: boolean;
  /** Ligar a TV a partir do standby pela rede. */
  powerOnFromStandby: 'supported' | 'requires-tv-setting' | 'unsupported' | 'unknown';
}

export const NO_CAPABILITIES: TVCapabilities = {
  keys: new Set(),
  longPress: false,
  textInput: false,
  appLaunch: false,
  volumeState: false,
  powerState: false,
  powerOnFromStandby: 'unknown',
};

export function supportsKey(caps: TVCapabilities | undefined, key: RemoteKey): boolean {
  return caps?.keys.has(key) ?? false;
}
