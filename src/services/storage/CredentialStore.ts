/**
 * Porta para segredos. No iOS é implementada sobre o Keychain (Etapa 6).
 * Nunca guardar chaves, certificados ou tokens em SQLite/arquivos.
 */
export interface CredentialStore {
  /** Garante que exista a identidade TLS do app e retorna sua referência. */
  ensureClientIdentity(): Promise<string>;
  setPinnedServerCert(deviceId: string, sha256: string): Promise<void>;
  getPinnedServerCert(deviceId: string): Promise<string | undefined>;
  removeDeviceSecrets(deviceId: string): Promise<void>;
}
