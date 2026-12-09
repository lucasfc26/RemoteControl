import {
  createSelfSignedCertificate,
  parsePkcs1PublicKey,
  rsaPublicKeyFromCertificate,
  type RsaPublicKey,
} from '@/protocols/android-tv/crypto/x509';

import type { ClientKeyProvider } from './ports';

export const CLIENT_IDENTITY_ALIAS = 'smart-remote.client-identity.v1';

export interface ClientIdentity {
  alias: string;
  certificateDer: Uint8Array;
  publicKey: RsaPublicKey;
}

/**
 * Garante a identidade TLS do app (par RSA + certificado autoassinado).
 * Criada uma única vez por instalação; reutilizada com todas as TVs.
 */
export class ClientIdentityService {
  private cached?: ClientIdentity;

  constructor(
    private readonly keys: ClientKeyProvider,
    private readonly randomBytes: (n: number) => Uint8Array,
    private readonly alias = CLIENT_IDENTITY_ALIAS,
  ) {}

  async ensure(): Promise<ClientIdentity> {
    if (this.cached) return this.cached;
    const existing = await this.keys.getCertificate(this.alias);
    if (existing) {
      this.cached = {
        alias: this.alias,
        certificateDer: existing,
        publicKey: rsaPublicKeyFromCertificate(existing),
      };
      return this.cached;
    }
    const publicKeyDer = await this.keys.generateKeyPair(this.alias);
    const publicKey = parsePkcs1PublicKey(publicKeyDer);
    const serial = this.randomBytes(16);
    serial[0] = (serial[0] ?? 0) & 0x7f; // serial positivo
    const now = new Date();
    const certificateDer = await createSelfSignedCertificate({
      commonName: 'Smart Remote',
      publicKey,
      serialNumber: serial,
      notBefore: new Date(now.getTime() - 24 * 3600 * 1000),
      notAfter: new Date(Date.UTC(now.getUTCFullYear() + 20, 0, 1)),
      sign: (tbs) => this.keys.sign(this.alias, tbs),
    });
    await this.keys.storeCertificate(this.alias, certificateDer);
    this.cached = { alias: this.alias, certificateDer, publicKey };
    return this.cached;
  }

  /** Apaga a identidade (todas as TVs precisarão ser pareadas novamente). */
  async reset(): Promise<void> {
    this.cached = undefined;
    await this.keys.deleteIdentity(this.alias);
  }
}
