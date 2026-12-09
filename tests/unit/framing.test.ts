import { frame, MessageDeframer, MAX_MESSAGE_SIZE } from '@/protocols/android-tv/proto/framing';

const msg = (n: number, fill = 1) => new Uint8Array(n).fill(fill);

describe('framing (length-delimited)', () => {
  it('prefixa com o tamanho em varint', () => {
    expect(Array.from(frame(Uint8Array.of(8, 2)))).toEqual([2, 8, 2]);
    expect(Array.from(frame(msg(200)).slice(0, 2))).toEqual([0xc8, 0x01]);
  });

  it('remonta mensagem dividida em vários pedaços', () => {
    const d = new MessageDeframer();
    const framed = frame(msg(300, 7));
    expect(d.push(framed.slice(0, 1))).toEqual([]);
    expect(d.push(framed.slice(1, 150))).toEqual([]);
    const out = d.push(framed.slice(150));
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual(msg(300, 7));
    expect(d.pendingBytes).toBe(0);
  });

  it('separa várias mensagens no mesmo pedaço', () => {
    const d = new MessageDeframer();
    const a = frame(msg(3, 1));
    const b = frame(msg(5, 2));
    const c = frame(msg(2, 3));
    const joined = new Uint8Array([...a, ...b, ...c.slice(0, 2)]);
    expect(d.push(joined).map((m) => m.length)).toEqual([3, 5]);
    expect(d.push(c.slice(2)).map((m) => m.length)).toEqual([2]);
  });

  it('aceita mensagem vazia', () => {
    expect(new MessageDeframer().push(Uint8Array.of(0))).toEqual([new Uint8Array(0)]);
  });

  it('rejeita tamanho absurdo', () => {
    const d = new MessageDeframer();
    const big = frame(msg(1));
    big[0] = 0xff;
    const bad = Uint8Array.of(0xff, 0xff, 0x7f);
    expect(() => d.push(bad)).toThrow(/inválido/);
    expect(MAX_MESSAGE_SIZE).toBeLessThan(0x1fffff);
  });
});
