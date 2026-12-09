import { createHash } from 'crypto';

import {
  computePairingSecret,
  normalizePairingCode,
} from '@/protocols/android-tv/crypto/pairingSecret';
import { bytesEqual } from '@/utils/bytes';

import { generateRsa, jwkModExp, validCodeFor } from '../mocks/FakeAndroidTV';

const client = generateRsa();
const server = generateRsa();
const c = jwkModExp(client.publicKey);
const s = jwkModExp(server.publicKey);
const ck = { modulus: c.n, exponent: c.e };
const sk = { modulus: s.n, exponent: s.e };

describe('segredo de pareamento', () => {
  it('confere com cálculo independente (node:crypto)', () => {
    const code = validCodeFor(client.publicKey, server.publicKey);
    const result = computePairingSecret(ck, sk, code);
    expect(result.ok).toBe(true);
    const expected = createHash('sha256')
      .update(c.n)
      .update(c.e)
      .update(s.n)
      .update(s.e)
      .update(Buffer.from(code.slice(2), 'hex'))
      .digest();
    expect(result.ok && bytesEqual(result.secret, expected)).toBe(true);
  });

  it('aceita minúsculas e espaços', () => {
    const code = validCodeFor(client.publicKey, server.publicKey);
    expect(
      computePairingSecret(
        ck,
        sk,
        ` ${code.toLowerCase().slice(0, 3)} ${code.toLowerCase().slice(3)} `,
      ).ok,
    ).toBe(true);
    expect(normalizePairingCode(' ab 12c ')).toBe('AB12C');
  });

  it('detecta código digitado errado pela soma de verificação', () => {
    const code = validCodeFor(client.publicKey, server.publicKey);
    const wrongFirst = ((parseInt(code.slice(0, 2), 16) + 1) % 256).toString(16).padStart(2, '0');
    expect(computePairingSecret(ck, sk, wrongFirst + code.slice(2))).toEqual({
      ok: false,
      reason: 'CHECKSUM_MISMATCH',
    });
  });

  it.each(['12345', '1234567', 'GHIJKL', ''])('rejeita formato inválido "%s"', (code) => {
    expect(computePairingSecret(ck, sk, code)).toEqual({ ok: false, reason: 'INVALID_FORMAT' });
  });
});
