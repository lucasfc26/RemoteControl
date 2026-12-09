/**
 * Codificação/decodificação DER mínima (ASN.1) para montar e ler certificados
 * X.509 RSA. Referências: ITU-T X.690 (DER) e RFC 5280 (X.509).
 */
import { concatBytes, utf8Encode } from '@/utils/bytes';

export const Tag = {
  INTEGER: 0x02,
  BIT_STRING: 0x03,
  NULL: 0x05,
  OID: 0x06,
  UTF8_STRING: 0x0c,
  SEQUENCE: 0x30,
  SET: 0x31,
  UTC_TIME: 0x17,
  GENERALIZED_TIME: 0x18,
  CONTEXT_0: 0xa0,
} as const;

function encodeLength(len: number): Uint8Array {
  if (len < 0x80) return Uint8Array.of(len);
  const bytes: number[] = [];
  let v = len;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v = Math.floor(v / 256);
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

export function tlv(tag: number, value: Uint8Array): Uint8Array {
  return concatBytes(Uint8Array.of(tag), encodeLength(value.length), value);
}

export const seq = (...items: Uint8Array[]) => tlv(Tag.SEQUENCE, concatBytes(...items));
export const set = (...items: Uint8Array[]) => tlv(Tag.SET, concatBytes(...items));
export const derNull = () => Uint8Array.of(Tag.NULL, 0);
export const utf8String = (s: string) => tlv(Tag.UTF8_STRING, utf8Encode(s));
export const bitString = (bytes: Uint8Array) =>
  tlv(Tag.BIT_STRING, concatBytes(Uint8Array.of(0), bytes));

/** INTEGER positivo a partir de bytes big-endian sem sinal. */
export function unsignedInteger(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  let v: Uint8Array = bytes.slice(start);
  if ((v[0] ?? 0) & 0x80) v = concatBytes(Uint8Array.of(0), v);
  return tlv(Tag.INTEGER, v);
}

export function smallInteger(n: number): Uint8Array {
  return unsignedInteger(Uint8Array.of(n));
}

export function oid(dotted: string): Uint8Array {
  const parts = dotted.split('.').map(Number);
  const [a, b, ...rest] = parts;
  if (a === undefined || b === undefined) throw new Error('OID inválido');
  const out: number[] = [a * 40 + b];
  for (const n of rest) {
    const stack: number[] = [];
    let v = n;
    do {
      stack.unshift(v & 0x7f);
      v = Math.floor(v / 128);
    } while (v > 0);
    for (let i = 0; i < stack.length - 1; i++) stack[i]! |= 0x80;
    out.push(...stack);
  }
  return tlv(Tag.OID, Uint8Array.from(out));
}

function two(n: number): string {
  return n.toString().padStart(2, '0');
}

/** UTCTime até 2049, GeneralizedTime a partir de 2050 (RFC 5280 §4.1.2.5). */
export function time(date: Date): Uint8Array {
  const y = date.getUTCFullYear();
  const rest =
    two(date.getUTCMonth() + 1) +
    two(date.getUTCDate()) +
    two(date.getUTCHours()) +
    two(date.getUTCMinutes()) +
    two(date.getUTCSeconds()) +
    'Z';
  if (y < 2050) return tlv(Tag.UTC_TIME, utf8Encode(two(y % 100) + rest));
  return tlv(Tag.GENERALIZED_TIME, utf8Encode(y.toString() + rest));
}

// ---------- Leitura ----------

export interface DerNode {
  tag: number;
  /** Conteúdo (sem tag e tamanho). */
  value: Uint8Array;
  /** Bytes completos do elemento (tag + tamanho + conteúdo). */
  raw: Uint8Array;
}

export function readNode(bytes: Uint8Array, offset = 0): DerNode & { next: number } {
  const tag = bytes[offset];
  let lenByte = bytes[offset + 1];
  if (tag === undefined || lenByte === undefined) throw new Error('DER truncado');
  let pos = offset + 2;
  let len = lenByte;
  if (lenByte & 0x80) {
    const n = lenByte & 0x7f;
    if (n === 0 || n > 4) throw new Error('Tamanho DER não suportado');
    len = 0;
    for (let i = 0; i < n; i++) {
      lenByte = bytes[pos++];
      if (lenByte === undefined) throw new Error('DER truncado');
      len = len * 256 + lenByte;
    }
  }
  const end = pos + len;
  if (end > bytes.length) throw new Error('DER truncado');
  return { tag, value: bytes.slice(pos, end), raw: bytes.slice(offset, end), next: end };
}

export function readChildren(value: Uint8Array): DerNode[] {
  const nodes: DerNode[] = [];
  let pos = 0;
  while (pos < value.length) {
    const n = readNode(value, pos);
    nodes.push({ tag: n.tag, value: n.value, raw: n.raw });
    pos = n.next;
  }
  return nodes;
}

/** Remove o zero inicial de sinal de um INTEGER positivo. */
export function integerMagnitude(value: Uint8Array): Uint8Array {
  let start = 0;
  while (start < value.length - 1 && value[start] === 0) start++;
  return value.slice(start);
}
