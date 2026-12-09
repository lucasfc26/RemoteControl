import {
  decodeVarint,
  encodeVarint,
  ProtoReader,
  ProtoWriter,
} from '@/protocols/android-tv/proto/wire';

describe('varint', () => {
  it.each([
    [0, [0]],
    [1, [1]],
    [127, [0x7f]],
    [128, [0x80, 0x01]],
    [300, [0xac, 0x02]],
    [622, [238, 4]],
  ])('codifica %i', (value, bytes) => {
    expect(Array.from(encodeVarint(value))).toEqual(bytes);
    expect(decodeVarint(Uint8Array.from(bytes))).toEqual({ value, length: bytes.length });
  });

  it('codifica int32 negativo em 10 bytes e decodifica de volta', () => {
    const bytes = encodeVarint(-1);
    expect(bytes.length).toBe(10);
    expect(decodeVarint(bytes)?.value).toBe(-1);
  });

  it('retorna undefined para varint incompleto', () => {
    expect(decodeVarint(Uint8Array.of(0x80))).toBeUndefined();
  });
});

describe('ProtoWriter/ProtoReader', () => {
  it('faz ida e volta de campos e submensagens', () => {
    const bytes = new ProtoWriter()
      .uint(1, 42)
      .string(2, 'olá')
      .message(3, (m) => m.bool(1, true).bytes(2, Uint8Array.of(9, 8)))
      .finish();
    const r = new ProtoReader(bytes);
    expect(r.uint(1)).toBe(42);
    expect(r.string(2)).toBe('olá');
    expect(r.message(3)?.bool(1)).toBe(true);
    expect(Array.from(r.message(3)?.bytes(2) ?? [])).toEqual([9, 8]);
    expect(r.has(4)).toBe(false);
  });

  it('ignora campos desconhecidos (fixed32/64)', () => {
    const bytes = Uint8Array.of(
      (5 << 3) | 5,
      1,
      2,
      3,
      4,
      (6 << 3) | 1,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      8,
      7,
    );
    const r = new ProtoReader(bytes);
    expect(r.uint(1)).toBe(7);
  });

  it('rejeita mensagem truncada', () => {
    expect(() => new ProtoReader(Uint8Array.of(0x12, 5, 1))).toThrow(/truncada/);
  });
});
