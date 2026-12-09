/**
 * Cálculo do segredo de pareamento do Android TV Remote v2.
 *
 * segredo = SHA-256( módulo_cliente ‖ expoente_cliente ‖ módulo_TV ‖ expoente_TV ‖ bytes(código[2..6]) )
 *
 * O código exibido na TV tem 6 dígitos hexadecimais. O primeiro byte do hash
 * deve ser igual aos 2 primeiros dígitos do código: isso detecta erro de
 * digitação e, como o hash inclui a chave pública da TV, prova que o
 * certificado recebido pertence à TV que mostrou o código.
 * Fontes: androidtvremote2 (pairing.py), androidtv-remote (PairingManager.js),
 * descrição do protocolo v2 (wiki assistant-freebox-cloud).
 */
import { sha256 } from '@noble/hashes/sha2.js';

import { concatBytes, hexToBytes } from '@/utils/bytes';

import type { RsaPublicKey } from './x509';

export const PAIRING_CODE_REGEX = /^[0-9A-Fa-f]{6}$/;

export function normalizePairingCode(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase();
}

export type PairingSecretResult =
  { ok: true; secret: Uint8Array } | { ok: false; reason: 'INVALID_FORMAT' | 'CHECKSUM_MISMATCH' };

export function computePairingSecret(
  client: RsaPublicKey,
  server: RsaPublicKey,
  code: string,
): PairingSecretResult {
  const normalized = normalizePairingCode(code);
  if (!PAIRING_CODE_REGEX.test(normalized)) return { ok: false, reason: 'INVALID_FORMAT' };
  const codeBytes = hexToBytes(normalized);
  const secret = sha256(
    concatBytes(
      client.modulus,
      client.exponent,
      server.modulus,
      server.exponent,
      codeBytes.slice(1),
    ),
  );
  if (secret[0] !== codeBytes[0]) return { ok: false, reason: 'CHECKSUM_MISMATCH' };
  return { ok: true, secret };
}

export function sha256Hex(data: Uint8Array): string {
  return Array.from(sha256(data), (b) => b.toString(16).padStart(2, '0')).join('');
}
