/**
 * Codificador/decodificador mínimo do formato binário do Protocol Buffers
 * (wire format), suficiente para as mensagens do Android TV Remote v2.
 * Referência: https://protobuf.dev/programming-guides/encoding/
 *
 * Escolhido no lugar de geração de código para evitar uma cadeia de
 * ferramentas (protoc/buf) e manter tudo testável no Windows.
 */
import { concatBytes, utf8Decode, utf8Encode } from '@/utils/bytes';

export const WireType = { VARINT: 0, I64: 1, LEN: 2, I32: 5 } as const;

export function encodeVarint(value: number): Uint8Array {
  if (!Number.isInteger(value)) throw new Error(`Varint inválido: ${value}`);
  // Inteiros negativos (int32) são codificados em 10 bytes, complemento de 2 em 64 bits.
  let v = value < 0 ? BigInt.asUintN(64, BigInt(value)) : BigInt(value);
  const out: number[] = [];
  do {
    let byte = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) byte |= 0x80;
    out.push(byte);
  } while (v > 0n);
  return Uint8Array.from(out);
}

/** Lê um varint. Retorna undefined se os bytes ainda não chegaram por completo. */
export function decodeVarint(
  bytes: Uint8Array,
  offset = 0,
): { value: number; length: number } | undefined {
  let result = 0n;
  let shift = 0n;
  for (let i = offset; i < bytes.length && i < offset + 10; i++) {
    const b = bytes[i]!;
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      const signed = BigInt.asIntN(64, result);
      return { value: Number(signed), length: i - offset + 1 };
    }
    shift += 7n;
  }
  if (bytes.length - offset >= 10) throw new Error('Varint maior que 10 bytes');
  return undefined;
}

export class ProtoWriter {
  private parts: Uint8Array[] = [];

  private tag(field: number, wire: number): void {
    this.parts.push(encodeVarint((field << 3) | wire));
  }

  uint(field: number, value: number | undefined): this {
    if (value === undefined || value === 0) return this;
    this.tag(field, WireType.VARINT);
    this.parts.push(encodeVarint(value));
    return this;
  }

  bool(field: number, value: boolean | undefined): this {
    return this.uint(field, value ? 1 : 0);
  }

  bytes(field: number, value: Uint8Array | undefined): this {
    if (value === undefined) return this;
    this.tag(field, WireType.LEN);
    this.parts.push(encodeVarint(value.length), value);
    return this;
  }

  string(field: number, value: string | undefined): this {
    if (value === undefined || value === '') return this;
    return this.bytes(field, utf8Encode(value));
  }

  /** Submensagem; é escrita mesmo vazia (presença importa no oneof). */
  message(field: number, build: ((w: ProtoWriter) => void) | undefined): this {
    if (!build) return this;
    const w = new ProtoWriter();
    build(w);
    return this.bytes(field, w.finish());
  }

  finish(): Uint8Array {
    return concatBytes(...this.parts);
  }
}

export type ProtoField =
  | { field: number; wire: typeof WireType.VARINT; value: number }
  | { field: number; wire: typeof WireType.LEN; value: Uint8Array }
  | { field: number; wire: typeof WireType.I64 | typeof WireType.I32; value: Uint8Array };

/** Lê todos os campos de uma mensagem. Campos desconhecidos são preservados e ignorados. */
export function readFields(bytes: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let pos = 0;
  while (pos < bytes.length) {
    const tag = decodeVarint(bytes, pos);
    if (!tag) throw new Error('Mensagem protobuf truncada (tag)');
    pos += tag.length;
    const field = tag.value >>> 3;
    const wire = tag.value & 7;
    switch (wire) {
      case WireType.VARINT: {
        const v = decodeVarint(bytes, pos);
        if (!v) throw new Error('Mensagem protobuf truncada (varint)');
        pos += v.length;
        fields.push({ field, wire, value: v.value });
        break;
      }
      case WireType.LEN: {
        const len = decodeVarint(bytes, pos);
        if (!len) throw new Error('Mensagem protobuf truncada (tamanho)');
        pos += len.length;
        if (pos + len.value > bytes.length) throw new Error('Mensagem protobuf truncada (dados)');
        fields.push({ field, wire, value: bytes.slice(pos, pos + len.value) });
        pos += len.value;
        break;
      }
      case WireType.I64:
      case WireType.I32: {
        const size = wire === WireType.I64 ? 8 : 4;
        if (pos + size > bytes.length) throw new Error('Mensagem protobuf truncada (fixo)');
        fields.push({ field, wire, value: bytes.slice(pos, pos + size) });
        pos += size;
        break;
      }
      default:
        throw new Error(`Wire type não suportado: ${wire}`);
    }
  }
  return fields;
}

/** Acesso conveniente aos campos já lidos. */
export class ProtoReader {
  private readonly fields: ProtoField[];

  constructor(bytes: Uint8Array) {
    this.fields = readFields(bytes);
  }

  has(field: number): boolean {
    return this.fields.some((f) => f.field === field);
  }

  uint(field: number): number {
    const f = this.last(field);
    return f && f.wire === WireType.VARINT ? f.value : 0;
  }

  bool(field: number): boolean {
    return this.uint(field) !== 0;
  }

  bytes(field: number): Uint8Array | undefined {
    const f = this.last(field);
    return f && f.wire === WireType.LEN ? f.value : undefined;
  }

  string(field: number): string {
    const b = this.bytes(field);
    return b ? utf8Decode(b) : '';
  }

  message(field: number): ProtoReader | undefined {
    const b = this.bytes(field);
    return b ? new ProtoReader(b) : undefined;
  }

  repeatedMessages(field: number): ProtoReader[] {
    return this.fields
      .filter(
        (f): f is Extract<ProtoField, { wire: 2 }> => f.field === field && f.wire === WireType.LEN,
      )
      .map((f) => new ProtoReader(f.value));
  }

  private last(field: number): ProtoField | undefined {
    for (let i = this.fields.length - 1; i >= 0; i--) {
      if (this.fields[i]!.field === field) return this.fields[i];
    }
    return undefined;
  }
}
