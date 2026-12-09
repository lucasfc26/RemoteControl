/**
 * Vetores de bytes publicados na descrição do protocolo v2
 * (wiki "Google TV (aka Android TV) Remote Control (v2)", assistant-freebox-cloud),
 * capturados de uma TV real por terceiros. Servem de teste de regressão
 * independente da nossa implementação.
 */
import {
  decodePairingMessage,
  encodePairingConfiguration,
  encodePairingOption,
  encodePairingRequest,
  encodePairingSecret,
} from '@/protocols/android-tv/proto/pairingMessages';
import { utf8Encode } from '@/utils/bytes';

const arr = (u: Uint8Array) => Array.from(u);

describe('mensagens de pareamento', () => {
  it('PairingOption igual ao vetor publicado', () => {
    expect(arr(encodePairingOption())).toEqual([
      8, 2, 16, 200, 1, 162, 1, 8, 10, 4, 8, 3, 16, 6, 24, 1,
    ]);
  });

  it('PairingConfiguration igual ao vetor publicado', () => {
    expect(arr(encodePairingConfiguration())).toEqual([
      8, 2, 16, 200, 1, 242, 1, 8, 10, 4, 8, 3, 16, 6, 16, 1,
    ]);
  });

  it('PairingRequest segue o formato publicado', () => {
    const service = 'info.kodono.assistant';
    const client = 'interface web';
    const expected = [
      8,
      2,
      16,
      200,
      1,
      82,
      2 + service.length + 2 + client.length,
      10,
      service.length,
      ...utf8Encode(service),
      18,
      client.length,
      ...utf8Encode(client),
    ];
    expect(arr(encodePairingRequest(service, client))).toEqual(expected);
  });

  it('PairingSecret tem 42 bytes com segredo de 32 bytes', () => {
    const bytes = encodePairingSecret(new Uint8Array(32).fill(0xab));
    expect(bytes.length).toBe(42);
    expect(arr(bytes.slice(0, 10))).toEqual([8, 2, 16, 200, 1, 194, 2, 34, 10, 32]);
  });

  it('decodifica as respostas da TV', () => {
    expect(decodePairingMessage(Uint8Array.of(8, 2, 16, 200, 1, 90, 0))).toMatchObject({
      kind: 'pairingRequestAck',
      status: 200,
      protocolVersion: 2,
    });
    expect(decodePairingMessage(Uint8Array.of(8, 2, 16, 200, 1, 250, 1, 0))).toMatchObject({
      kind: 'pairingConfigurationAck',
    });
    expect(decodePairingMessage(Uint8Array.of(8, 2, 16, 144, 3))).toMatchObject({ status: 400 });
    expect(decodePairingMessage(Uint8Array.of(8, 2, 16, 145, 3))).toMatchObject({ status: 401 });
  });
});
