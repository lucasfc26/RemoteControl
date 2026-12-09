/** Vetores do wiki do protocolo v2 (capturas de TV real por terceiros). */
import {
  decodeRemoteMessage,
  encodeKeyInject,
  encodePingResponse,
  encodeRemoteConfigure,
  encodeRemoteSetActive,
  encodeImeBatchEdit,
  encodeAppLinkLaunch,
  KeyDirection,
} from '@/protocols/android-tv/proto/remoteMessages';
import { ProtoWriter, ProtoReader } from '@/protocols/android-tv/proto/wire';
import { utf8Encode } from '@/utils/bytes';

const arr = (u: Uint8Array) => Array.from(u);

describe('mensagens do controle', () => {
  it('remote_configure segue o vetor publicado (36 bytes, pacote de 15 caracteres)', () => {
    const pkg = 'androidtvremote';
    const bytes = encodeRemoteConfigure(622, {
      model: '',
      vendor: '',
      packageName: pkg,
      appVersion: '1.0.0',
    });
    expect(arr(bytes)).toEqual([
      10,
      34,
      8,
      238,
      4,
      18,
      29,
      24,
      1,
      34,
      1,
      49,
      42,
      15,
      ...utf8Encode(pkg),
      50,
      5,
      ...utf8Encode('1.0.0'),
    ]);
    expect(bytes.length).toBe(36);
  });

  it('remote_set_active igual ao vetor publicado', () => {
    expect(arr(encodeRemoteSetActive(622))).toEqual([18, 3, 8, 238, 4]);
  });

  it('pong igual ao vetor publicado', () => {
    expect(arr(encodePingResponse(25))).toEqual([74, 2, 8, 25]);
  });

  it('tecla VOLUME_UP início/fim igual ao vetor publicado', () => {
    expect(arr(encodeKeyInject(24, KeyDirection.START_LONG))).toEqual([82, 4, 8, 24, 16, 1]);
    expect(arr(encodeKeyInject(24, KeyDirection.END_LONG))).toEqual([82, 4, 8, 24, 16, 2]);
    expect(arr(encodeKeyInject(166, KeyDirection.SHORT))).toEqual([82, 5, 8, 166, 1, 16, 3]);
  });

  it('abrir app por deep link', () => {
    const link = 'https://www.netflix.com/title';
    const r = new ProtoReader(encodeAppLinkLaunch(link));
    expect(r.message(90)?.string(1)).toBe(link);
  });

  it('texto (IME) leva contadores e texto', () => {
    const r = new ProtoReader(encodeImeBatchEdit(3, 7, 'abc'));
    const edit = r.message(21)!;
    expect(edit.uint(1)).toBe(3);
    expect(edit.uint(2)).toBe(7);
    expect(edit.message(3)?.message(2)?.string(2)).toBe('abc');
  });

  it('decodifica ping da TV', () => {
    expect(decodeRemoteMessage(Uint8Array.of(66, 6, 8, 25, 16, 186, 223, 1))).toEqual({
      kind: 'pingRequest',
      val1: 25,
    });
  });

  it('decodifica remote_configure da TV com dados do aparelho', () => {
    const bytes = new ProtoWriter()
      .message(1, (m) =>
        m.uint(1, 622).message(2, (d) => d.string(1, '50P635').string(2, 'TCL').string(6, '5.0')),
      )
      .finish();
    expect(decodeRemoteMessage(bytes)).toEqual({
      kind: 'configure',
      features: 622,
      deviceInfo: { model: '50P635', vendor: 'TCL', packageName: '', appVersion: '5.0' },
    });
  });

  it('decodifica ligado e volume', () => {
    expect(decodeRemoteMessage(Uint8Array.of(194, 2, 2, 8, 1))).toEqual({
      kind: 'start',
      started: true,
    });
    const vol = new ProtoWriter()
      .message(50, (m) => m.uint(6, 100).uint(7, 12).bool(8, true))
      .finish();
    expect(decodeRemoteMessage(vol)).toEqual({ kind: 'volume', level: 12, max: 100, muted: true });
  });

  it('mensagem desconhecida não quebra', () => {
    expect(decodeRemoteMessage(Uint8Array.of(0xf2, 0x03, 0))).toMatchObject({ kind: 'unknown' });
  });
});
