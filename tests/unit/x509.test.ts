import { X509Certificate } from 'crypto';

import { rsaPublicKeyFromCertificate } from '@/protocols/android-tv/crypto/x509';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';
import { bytesEqual } from '@/utils/bytes';

import { jwkModExp } from '../mocks/FakeAndroidTV';
import { MemoryKeyProvider, nodeRandom } from '../helpers/nodeKeys';

describe('certificado autoassinado do cliente', () => {
  it('gera um X.509 válido, verificável pelo OpenSSL do Node', async () => {
    const keys = new MemoryKeyProvider();
    const service = new ClientIdentityService(keys, nodeRandom, 'teste');
    const identity = await service.ensure();

    const cert = new X509Certificate(Buffer.from(identity.certificateDer));
    const publicKey = keys.publicKeyOf('teste');
    expect(cert.verify(publicKey)).toBe(true);
    expect(cert.subject).toContain('CN=Smart Remote');
    expect(cert.issuer).toBe(cert.subject);
    expect(cert.publicKey.equals(publicKey)).toBe(true);
    expect(new Date(cert.validTo).getTime()).toBeGreaterThan(
      Date.now() + 10 * 365 * 24 * 3600 * 1000,
    );
  });

  it('reutiliza a identidade existente', async () => {
    const keys = new MemoryKeyProvider();
    const first = await new ClientIdentityService(keys, nodeRandom, 'a').ensure();
    const second = await new ClientIdentityService(keys, nodeRandom, 'a').ensure();
    expect(bytesEqual(first.certificateDer, second.certificateDer)).toBe(true);
    expect(keys.keys.size).toBe(1);
  });

  it('extrai módulo e expoente iguais aos do OpenSSL', async () => {
    const keys = new MemoryKeyProvider();
    const identity = await new ClientIdentityService(keys, nodeRandom, 'b').ensure();
    const parsed = rsaPublicKeyFromCertificate(identity.certificateDer);
    const ref = jwkModExp(keys.publicKeyOf('b'));
    expect(bytesEqual(parsed.modulus, ref.n)).toBe(true);
    expect(Array.from(parsed.exponent)).toEqual([1, 0, 1]);
  });

  it('rejeita dados que não são certificado', () => {
    expect(() => rsaPublicKeyFromCertificate(Uint8Array.of(1, 2, 3))).toThrow();
  });
});
