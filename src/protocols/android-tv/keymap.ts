import type { RemoteKey } from '@/protocols/core';

/**
 * Tradução para códigos Android (android.view.KeyEvent), documentados em
 * https://developer.android.com/reference/android/view/KeyEvent.
 * O efeito de cada tecla na TCL 50P635 só é confirmado no teste real
 * (docs/supported-devices.md).
 */
export const ANDROID_KEYCODES: Readonly<Record<RemoteKey, number>> = {
  UP: 19,
  DOWN: 20,
  LEFT: 21,
  RIGHT: 22,
  OK: 23,
  BACK: 4,
  HOME: 3,
  MENU: 82,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  MUTE: 164,
  PLAY: 126,
  PAUSE: 127,
  PLAY_PAUSE: 85,
  STOP: 86,
  REWIND: 89,
  FAST_FORWARD: 90,
  NEXT: 87,
  PREVIOUS: 88,
  CHANNEL_UP: 166,
  CHANNEL_DOWN: 167,
  POWER: 26,
  SETTINGS: 176,
  GUIDE: 172,
  INFO: 165,
  INPUT_SOURCE: 178,
};
