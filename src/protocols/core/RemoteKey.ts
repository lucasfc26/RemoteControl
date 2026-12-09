/**
 * Comandos lógicos do controle remoto, independentes de fabricante.
 * Cada adaptador de protocolo traduz estes valores para o código nativo
 * do aparelho (ex.: KEYCODE_* no Android TV).
 */
export const REMOTE_KEYS = [
  // Navegação
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'OK',
  'BACK',
  'HOME',
  'MENU',
  // Volume
  'VOLUME_UP',
  'VOLUME_DOWN',
  'MUTE',
  // Reprodução
  'PLAY',
  'PAUSE',
  'PLAY_PAUSE',
  'STOP',
  'REWIND',
  'FAST_FORWARD',
  'NEXT',
  'PREVIOUS',
  // Canais
  'CHANNEL_UP',
  'CHANNEL_DOWN',
  // Outros
  'POWER',
  'SETTINGS',
  'GUIDE',
  'INFO',
  'INPUT_SOURCE',
] as const;

export type RemoteKey = (typeof REMOTE_KEYS)[number];

export type RemoteKeyGroup = 'navigation' | 'volume' | 'playback' | 'channel' | 'system';

export const REMOTE_KEY_GROUP: Readonly<Record<RemoteKey, RemoteKeyGroup>> = {
  UP: 'navigation',
  DOWN: 'navigation',
  LEFT: 'navigation',
  RIGHT: 'navigation',
  OK: 'navigation',
  BACK: 'navigation',
  HOME: 'navigation',
  MENU: 'navigation',
  VOLUME_UP: 'volume',
  VOLUME_DOWN: 'volume',
  MUTE: 'volume',
  PLAY: 'playback',
  PAUSE: 'playback',
  PLAY_PAUSE: 'playback',
  STOP: 'playback',
  REWIND: 'playback',
  FAST_FORWARD: 'playback',
  NEXT: 'playback',
  PREVIOUS: 'playback',
  CHANNEL_UP: 'channel',
  CHANNEL_DOWN: 'channel',
  POWER: 'system',
  SETTINGS: 'system',
  GUIDE: 'system',
  INFO: 'system',
  INPUT_SOURCE: 'system',
};

/** Teclas em que manter pressionado faz sentido (repetição / long press). */
export const REPEATABLE_KEYS: ReadonlySet<RemoteKey> = new Set<RemoteKey>([
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'VOLUME_UP',
  'VOLUME_DOWN',
  'CHANNEL_UP',
  'CHANNEL_DOWN',
  'REWIND',
  'FAST_FORWARD',
]);

export function isRemoteKey(value: unknown): value is RemoteKey {
  return typeof value === 'string' && (REMOTE_KEYS as readonly string[]).includes(value);
}

/** Como a tecla é pressionada. LONG_START/LONG_END só quando o protocolo suporta. */
export type KeyPressAction = 'SHORT' | 'LONG_START' | 'LONG_END';
