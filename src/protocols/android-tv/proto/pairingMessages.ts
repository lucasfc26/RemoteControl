/**
 * Mensagens do pareamento (porta 6467). Números de campo conforme
 * `pairingmessage.proto` do protocolo de pareamento do Google TV
 * (android.googlesource.com/platform/external/google-tv-pairing-protocol),
 * também usado por androidtvremote2 e androidtv-remote.
 */
import { ProtoReader, ProtoWriter } from './wire';

export const PROTOCOL_VERSION = 2;

export const PairingStatus = {
  OK: 200,
  ERROR: 400,
  BAD_CONFIGURATION: 401,
  BAD_SECRET: 402,
} as const;

export const EncodingType = { HEXADECIMAL: 3 } as const;
export const RoleType = { INPUT: 1 } as const;

/** Campos do envelope PairingMessage. */
const F = {
  protocolVersion: 1,
  status: 2,
  pairingRequest: 10,
  pairingRequestAck: 11,
  pairingOption: 20,
  pairingConfiguration: 30,
  pairingConfigurationAck: 31,
  pairingSecret: 40,
  pairingSecretAck: 41,
} as const;

export type PairingMessageKind =
  | 'pairingRequest'
  | 'pairingRequestAck'
  | 'pairingOption'
  | 'pairingConfiguration'
  | 'pairingConfigurationAck'
  | 'pairingSecret'
  | 'pairingSecretAck'
  | 'unknown';

export interface DecodedPairingMessage {
  protocolVersion: number;
  status: number;
  kind: PairingMessageKind;
  serverName?: string;
  secret?: Uint8Array;
}

function envelope(build: (w: ProtoWriter) => void): Uint8Array {
  const w = new ProtoWriter()
    .uint(F.protocolVersion, PROTOCOL_VERSION)
    .uint(F.status, PairingStatus.OK);
  build(w);
  return w.finish();
}

const hexEncoding = (w: ProtoWriter) => w.uint(1, EncodingType.HEXADECIMAL).uint(2, 6);

export function encodePairingRequest(serviceName: string, clientName: string): Uint8Array {
  return envelope((w) =>
    w.message(F.pairingRequest, (m) => m.string(1, serviceName).string(2, clientName)),
  );
}

export function encodePairingOption(): Uint8Array {
  return envelope((w) =>
    w.message(F.pairingOption, (m) => m.message(1, hexEncoding).uint(3, RoleType.INPUT)),
  );
}

export function encodePairingConfiguration(): Uint8Array {
  return envelope((w) =>
    w.message(F.pairingConfiguration, (m) => m.message(1, hexEncoding).uint(2, RoleType.INPUT)),
  );
}

export function encodePairingSecret(secret: Uint8Array): Uint8Array {
  return envelope((w) => w.message(F.pairingSecret, (m) => m.bytes(1, secret)));
}

export function decodePairingMessage(bytes: Uint8Array): DecodedPairingMessage {
  const r = new ProtoReader(bytes);
  const base = { protocolVersion: r.uint(F.protocolVersion), status: r.uint(F.status) };
  if (r.has(F.pairingRequestAck)) {
    return {
      ...base,
      kind: 'pairingRequestAck',
      serverName: r.message(F.pairingRequestAck)?.string(1),
    };
  }
  if (r.has(F.pairingOption)) return { ...base, kind: 'pairingOption' };
  if (r.has(F.pairingConfigurationAck)) return { ...base, kind: 'pairingConfigurationAck' };
  if (r.has(F.pairingSecretAck)) {
    return { ...base, kind: 'pairingSecretAck', secret: r.message(F.pairingSecretAck)?.bytes(1) };
  }
  if (r.has(F.pairingRequest)) return { ...base, kind: 'pairingRequest' };
  if (r.has(F.pairingConfiguration)) return { ...base, kind: 'pairingConfiguration' };
  if (r.has(F.pairingSecret)) {
    return { ...base, kind: 'pairingSecret', secret: r.message(F.pairingSecret)?.bytes(1) };
  }
  return { ...base, kind: 'unknown' };
}
