/**
 * Mensagens do canal de controle (porta 6466), conforme `remotemessage.proto`
 * obtido por engenharia reversa pela comunidade (androidtvremote2,
 * androidtv-remote). Somente os campos usados pelo app estão aqui.
 */
import { ProtoReader, ProtoWriter } from './wire';

/** Bits de recursos negociados em remote_configure / remote_set_active. */
export const Feature = {
  PING: 1,
  KEY: 2,
  IME: 4,
  VOICE: 8,
  POWER: 32,
  VOLUME: 64,
  APP_LINK: 512,
} as const;

/** Recursos que o app solicita (voz não é usada). */
export const CLIENT_FEATURES =
  Feature.PING | Feature.KEY | Feature.IME | Feature.POWER | Feature.VOLUME | Feature.APP_LINK;

export const KeyDirection = { START_LONG: 1, END_LONG: 2, SHORT: 3 } as const;
export type KeyDirectionValue = (typeof KeyDirection)[keyof typeof KeyDirection];

const F = {
  remoteConfigure: 1,
  remoteSetActive: 2,
  remoteError: 3,
  remotePingRequest: 8,
  remotePingResponse: 9,
  remoteKeyInject: 10,
  remoteImeKeyInject: 20,
  remoteImeBatchEdit: 21,
  remoteImeShowRequest: 22,
  remoteStart: 40,
  remoteSetVolumeLevel: 50,
  remoteAppLinkLaunchRequest: 90,
} as const;

export interface RemoteDeviceInfo {
  model: string;
  vendor: string;
  packageName: string;
  appVersion: string;
}

export type DecodedRemoteMessage =
  | { kind: 'configure'; features: number; deviceInfo: RemoteDeviceInfo }
  | { kind: 'setActive'; active: number }
  | { kind: 'error'; value: boolean }
  | { kind: 'pingRequest'; val1: number }
  | { kind: 'start'; started: boolean }
  | { kind: 'volume'; level: number; max: number; muted: boolean }
  | { kind: 'imeKeyInject'; appPackage: string; imeCounter: number; fieldCounter: number }
  | { kind: 'imeBatchEdit'; imeCounter: number; fieldCounter: number }
  | { kind: 'imeShowRequest'; fieldCounter?: number }
  | { kind: 'unknown'; fields: number[] };

export interface ClientInfo {
  model: string;
  vendor: string;
  packageName: string;
  appVersion: string;
}

export function encodeRemoteConfigure(features: number, client: ClientInfo): Uint8Array {
  return new ProtoWriter()
    .message(F.remoteConfigure, (m) =>
      m
        .uint(1, features)
        .message(2, (d) =>
          d
            .string(1, client.model)
            .string(2, client.vendor)
            .uint(3, 1)
            .string(4, '1')
            .string(5, client.packageName)
            .string(6, client.appVersion),
        ),
    )
    .finish();
}

export function encodeRemoteSetActive(features: number): Uint8Array {
  return new ProtoWriter().message(F.remoteSetActive, (m) => m.uint(1, features)).finish();
}

export function encodePingResponse(val1: number): Uint8Array {
  return new ProtoWriter().message(F.remotePingResponse, (m) => m.uint(1, val1)).finish();
}

export function encodeKeyInject(keyCode: number, direction: KeyDirectionValue): Uint8Array {
  return new ProtoWriter()
    .message(F.remoteKeyInject, (m) => m.uint(1, keyCode).uint(2, direction))
    .finish();
}

export function encodeAppLinkLaunch(appLink: string): Uint8Array {
  return new ProtoWriter()
    .message(F.remoteAppLinkLaunchRequest, (m) => m.string(1, appLink))
    .finish();
}

/**
 * Insere texto no campo focado da TV (RemoteImeBatchEdit > RemoteEditInfo >
 * RemoteImeObject{start=1, end=2, value=3}), cursor no fim do texto, como o
 * `send_text` do androidtvremote2.
 */
export function encodeImeBatchEdit(
  imeCounter: number,
  fieldCounter: number,
  text: string,
): Uint8Array {
  const cursor = text.length;
  return new ProtoWriter()
    .message(F.remoteImeBatchEdit, (m) =>
      m
        .uint(1, imeCounter)
        .uint(2, fieldCounter)
        .message(3, (e) =>
          e.uint(1, 1).message(2, (o) => o.uint(1, cursor).uint(2, cursor).string(3, text)),
        ),
    )
    .finish();
}

export function decodeRemoteMessage(bytes: Uint8Array): DecodedRemoteMessage {
  const r = new ProtoReader(bytes);

  const configure = r.message(F.remoteConfigure);
  if (configure) {
    const info = configure.message(2);
    return {
      kind: 'configure',
      features: configure.uint(1),
      deviceInfo: {
        model: info?.string(1) ?? '',
        vendor: info?.string(2) ?? '',
        packageName: info?.string(5) ?? '',
        appVersion: info?.string(6) ?? '',
      },
    };
  }
  const setActive = r.message(F.remoteSetActive);
  if (setActive) return { kind: 'setActive', active: setActive.uint(1) };

  const ping = r.message(F.remotePingRequest);
  if (ping) return { kind: 'pingRequest', val1: ping.uint(1) };

  const start = r.message(F.remoteStart);
  if (start) return { kind: 'start', started: start.bool(1) };

  const volume = r.message(F.remoteSetVolumeLevel);
  if (volume) {
    return { kind: 'volume', max: volume.uint(6), level: volume.uint(7), muted: volume.bool(8) };
  }

  const imeKey = r.message(F.remoteImeKeyInject);
  if (imeKey) {
    const app = imeKey.message(1);
    return {
      kind: 'imeKeyInject',
      appPackage: app?.string(12) ?? '',
      imeCounter: app?.uint(1) ?? 0,
      fieldCounter: imeKey.message(2)?.uint(1) ?? 0,
    };
  }

  const imeEdit = r.message(F.remoteImeBatchEdit);
  if (imeEdit) {
    return { kind: 'imeBatchEdit', imeCounter: imeEdit.uint(1), fieldCounter: imeEdit.uint(2) };
  }
  const show = r.message(F.remoteImeShowRequest);
  if (show) return { kind: 'imeShowRequest', fieldCounter: show.message(2)?.uint(1) };

  const error = r.message(F.remoteError);
  if (error) return { kind: 'error', value: error.bool(1) };

  const fields: number[] = [];
  for (let f = 1; f <= 100; f++) if (r.has(f)) fields.push(f);
  return { kind: 'unknown', fields };
}
