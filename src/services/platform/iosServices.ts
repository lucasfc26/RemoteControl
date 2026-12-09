/** Implementações das portas sobre o módulo nativo iOS. */
import type { SmartRemoteNativeModule } from '../../../modules/smart-remote-native';
import type { DetectedService } from '@/protocols/core';
import type { DiscoveryEvent, DiscoveryService } from '@/services/discovery/DiscoveryService';
import {
  TransportError,
  type SecureTransport,
  type SecureTransportOptions,
  type TransportErrorCode,
} from '@/services/networking/SecureTransport';
import type { ClientKeyProvider, SecretStore } from '@/services/security/ports';
import { base64ToBytes, bytesToBase64 } from '@/utils/bytes';

let nextId = 0;

const TRANSPORT_CODES: readonly TransportErrorCode[] = [
  'TIMEOUT',
  'REFUSED',
  'RESET',
  'TLS',
  'CERT_MISMATCH',
  'LOCAL_NETWORK_DENIED',
  'UNREACHABLE',
  'CLOSED',
];

function toTransportError(e: unknown): TransportError {
  const err = e as { code?: string; message?: string };
  const code = TRANSPORT_CODES.includes(err.code as TransportErrorCode)
    ? (err.code as TransportErrorCode)
    : 'UNKNOWN';
  return new TransportError(err.message ?? 'Erro de rede', code);
}

export class IosTlsTransport implements SecureTransport {
  private readonly id = `tls-${Date.now()}-${nextId++}`;
  private dataListeners = new Set<(c: Uint8Array) => void>();
  private closeListeners = new Set<(e?: TransportError) => void>();
  private subscriptions: { remove(): void }[] = [];
  private finished = false;

  constructor(private readonly native: SmartRemoteNativeModule) {}

  async connect(o: SecureTransportOptions): Promise<void> {
    this.subscriptions.push(
      this.native.addListener('onSocketData', (e) => {
        if (e.id === this.id) {
          const bytes = base64ToBytes(e.data);
          this.dataListeners.forEach((l) => l(bytes));
        }
      }),
      this.native.addListener('onSocketClose', (e) => {
        if (e.id !== this.id) return;
        this.finish(e.code ? toTransportError(e) : undefined);
      }),
    );
    try {
      await this.native.tlsConnect(
        this.id,
        o.host,
        o.port,
        o.clientIdentityAlias,
        o.pinnedServerCertSha256 ?? null,
        o.timeoutMs,
      );
    } catch (e) {
      this.cleanup();
      throw toTransportError(e);
    }
  }

  async write(data: Uint8Array): Promise<void> {
    try {
      await this.native.tlsWrite(this.id, bytesToBase64(data));
    } catch (e) {
      throw toTransportError(e);
    }
  }

  async close(): Promise<void> {
    await this.native.tlsClose(this.id).catch(() => undefined);
    this.finish();
  }

  getPeerCertificate(): Uint8Array | undefined {
    const b64 = this.native.tlsPeerCertificate(this.id);
    return b64 ? base64ToBytes(b64) : undefined;
  }

  onData(listener: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onClose(listener: (error?: TransportError) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  private finish(error?: TransportError): void {
    if (this.finished) return;
    this.finished = true;
    this.closeListeners.forEach((l) => l(error));
    this.cleanup();
  }

  private cleanup(): void {
    this.subscriptions.forEach((s) => s.remove());
    this.subscriptions = [];
  }
}

export class IosKeyProvider implements ClientKeyProvider {
  constructor(private readonly native: SmartRemoteNativeModule) {}
  async getCertificate(alias: string) {
    const b64 = await this.native.getCertificate(alias);
    return b64 ? base64ToBytes(b64) : undefined;
  }
  async generateKeyPair(alias: string) {
    return base64ToBytes(await this.native.generateKeyPair(alias));
  }
  async sign(alias: string, data: Uint8Array) {
    return base64ToBytes(await this.native.sign(alias, bytesToBase64(data)));
  }
  async storeCertificate(alias: string, der: Uint8Array) {
    await this.native.storeCertificate(alias, bytesToBase64(der));
  }
  async deleteIdentity(alias: string) {
    await this.native.deleteIdentity(alias);
  }
}

export class IosSecretStore implements SecretStore {
  constructor(private readonly native: SmartRemoteNativeModule) {}
  async get(key: string) {
    return (await this.native.secretGet(key)) ?? undefined;
  }
  async set(key: string, value: string) {
    await this.native.secretSet(key, value);
  }
  async remove(key: string) {
    await this.native.secretRemove(key);
  }
}

export class IosBonjourDiscovery implements DiscoveryService {
  private subscription?: { remove(): void };

  constructor(private readonly native: SmartRemoteNativeModule) {}

  async start(
    serviceTypes: readonly string[],
    listener: (event: DiscoveryEvent) => void,
  ): Promise<void> {
    await this.stop();
    this.subscription = this.native.addListener('onDiscovery', (e) => {
      if (e.type === 'found') {
        const service: DetectedService = {
          type: e.serviceType,
          host: e.host,
          port: e.port,
          txt: e.txt,
          source: 'mdns',
        };
        listener({ type: 'found', name: e.name, service });
      } else if (e.type === 'lost') {
        listener({ type: 'lost', name: e.name, serviceType: e.serviceType });
      } else {
        const error = new Error(e.message) as Error & { code?: string };
        error.code = e.code;
        listener({ type: 'error', error });
      }
    });
    await this.native.startDiscovery([...serviceTypes]);
  }

  async stop(): Promise<void> {
    this.subscription?.remove();
    this.subscription = undefined;
    await this.native.stopDiscovery();
  }
}
