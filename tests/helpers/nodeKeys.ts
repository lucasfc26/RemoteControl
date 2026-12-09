/** Provedor de chaves em memória (node:crypto) para testes. */
import { createPublicKey, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'crypto';

import type { ClientKeyProvider, SecretStore } from '@/services/security/ports';

export class MemoryKeyProvider implements ClientKeyProvider {
  keys = new Map<string, { privateKey: KeyObject; publicKey: KeyObject }>();
  certs = new Map<string, Uint8Array>();

  async getCertificate(alias: string) {
    return this.certs.get(alias);
  }
  async generateKeyPair(alias: string) {
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 0x10001 });
    this.keys.set(alias, pair);
    return new Uint8Array(pair.publicKey.export({ format: 'der', type: 'pkcs1' }));
  }
  async sign(alias: string, data: Uint8Array) {
    const k = this.keys.get(alias);
    if (!k) throw new Error('sem chave');
    return new Uint8Array(sign('sha256', data, k.privateKey));
  }
  async storeCertificate(alias: string, der: Uint8Array) {
    this.certs.set(alias, der);
  }
  async deleteIdentity(alias: string) {
    this.keys.delete(alias);
    this.certs.delete(alias);
  }
  publicKeyOf(alias: string): KeyObject {
    return createPublicKey(this.keys.get(alias)!.privateKey);
  }
}

export class MemorySecretStore implements SecretStore {
  data = new Map<string, string>();
  async get(k: string) {
    return this.data.get(k);
  }
  async set(k: string, v: string) {
    this.data.set(k, v);
  }
  async remove(k: string) {
    this.data.delete(k);
  }
}

export const nodeRandom = (n: number) => new Uint8Array(randomBytes(n));
