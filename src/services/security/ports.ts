/**
 * Portas de segurança. No iOS são implementadas sobre o Keychain
 * (`modules/smart-remote-native`). Nunca guardar chaves, certificados ou
 * impressões digitais em SQLite ou arquivos do app.
 */

/** Chave privada RSA do app; a chave nunca sai do armazenamento seguro. */
export interface ClientKeyProvider {
  /** Certificado DER já associado ao alias, se existir. */
  getCertificate(alias: string): Promise<Uint8Array | undefined>;
  /** Gera (substituindo) um par RSA 2048 e retorna a chave pública PKCS#1 DER. */
  generateKeyPair(alias: string): Promise<Uint8Array>;
  /** Assina com RSA PKCS#1 v1.5 + SHA-256. */
  sign(alias: string, data: Uint8Array): Promise<Uint8Array>;
  /** Guarda o certificado e o associa à chave privada (forma a identidade TLS). */
  storeCertificate(alias: string, certDer: Uint8Array): Promise<void>;
  deleteIdentity(alias: string): Promise<void>;
}

/** Pequenos segredos chave/valor (ex.: certificado fixado de cada TV). */
export interface SecretStore {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
