/**
 * Armazenamento de desenvolvimento para o harness no PC (fora do repositório):
 *   Windows: %USERPROFILE%\.smart-remote-dev\
 * Guarda a chave do cliente de TESTE em PEM com permissão restrita ao usuário.
 * O app iOS nunca usa isto: lá a chave fica no Keychain.
 */
import { generateKeyPairSync, randomBytes, sign, createPrivateKey } from 'crypto';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

import { certificateToPem } from '@/protocols/android-tv/crypto/x509';
import type { ClientKeyProvider, SecretStore } from '@/services/security/ports';
import { bytesToBase64 } from '@/utils/bytes';

import type { PemIdentity } from './NodeTlsTransport';

export const DEV_DIR =
  process.env.SMART_REMOTE_DEV_DIR ?? path.join(os.homedir(), '.smart-remote-dev');

const safe = (alias: string) => alias.replace(/[^a-zA-Z0-9._-]/g, '_');

async function writePrivate(file: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(DEV_DIR, { recursive: true });
  await fs.writeFile(file, data, { mode: 0o600 });
}

export class NodeFileKeyProvider implements ClientKeyProvider {
  private keyFile = (a: string) => path.join(DEV_DIR, `${safe(a)}.key.pem`);
  private certFile = (a: string) => path.join(DEV_DIR, `${safe(a)}.cert.der`);

  async getCertificate(alias: string): Promise<Uint8Array | undefined> {
    try {
      await fs.access(this.keyFile(alias));
      return new Uint8Array(await fs.readFile(this.certFile(alias)));
    } catch {
      return undefined;
    }
  }

  async generateKeyPair(alias: string): Promise<Uint8Array> {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicExponent: 0x10001,
    });
    await writePrivate(
      this.keyFile(alias),
      privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
    );
    return new Uint8Array(publicKey.export({ format: 'der', type: 'pkcs1' }));
  }

  async sign(alias: string, data: Uint8Array): Promise<Uint8Array> {
    const key = createPrivateKey(await fs.readFile(this.keyFile(alias), 'utf8'));
    return new Uint8Array(sign('sha256', data, key));
  }

  async storeCertificate(alias: string, der: Uint8Array): Promise<void> {
    await writePrivate(this.certFile(alias), der);
  }

  async deleteIdentity(alias: string): Promise<void> {
    await fs.rm(this.keyFile(alias), { force: true });
    await fs.rm(this.certFile(alias), { force: true });
  }

  async pem(alias: string): Promise<PemIdentity> {
    const cert = await this.getCertificate(alias);
    if (!cert) throw new Error(`Identidade "${alias}" não encontrada.`);
    return {
      keyPem: await fs.readFile(this.keyFile(alias), 'utf8'),
      certPem: certificateToPem(cert, bytesToBase64),
    };
  }
}

export class NodeFileSecretStore implements SecretStore {
  private file = path.join(DEV_DIR, 'pins.json');

  private async read(): Promise<Record<string, string>> {
    try {
      return JSON.parse(await fs.readFile(this.file, 'utf8')) as Record<string, string>;
    } catch {
      return {};
    }
  }

  async get(key: string) {
    return (await this.read())[key];
  }

  async set(key: string, value: string) {
    const data = await this.read();
    data[key] = value;
    await writePrivate(this.file, JSON.stringify(data, null, 2));
  }

  async remove(key: string) {
    const data = await this.read();
    delete data[key];
    await writePrivate(this.file, JSON.stringify(data, null, 2));
  }
}

export const nodeRandomBytes = (n: number) => new Uint8Array(randomBytes(n));
