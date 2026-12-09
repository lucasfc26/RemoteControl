/**
 * Interface JavaScript do módulo nativo iOS. Retorna `null` fora do iOS
 * (web, testes, Expo Go): nesse caso o app mostra os recursos como
 * indisponíveis, nunca simula conexões.
 */
import { requireOptionalNativeModule, type EventSubscription } from 'expo';

export type NativeDiscoveryEvent =
  | {
      type: 'found';
      name: string;
      serviceType: string;
      host: string;
      port: number;
      txt?: Record<string, string>;
    }
  | { type: 'lost'; name: string; serviceType: string }
  | { type: 'error'; code: string; message: string };

export interface SmartRemoteNativeModule {
  getCertificate(alias: string): Promise<string | null>;
  generateKeyPair(alias: string): Promise<string>;
  sign(alias: string, dataBase64: string): Promise<string>;
  storeCertificate(alias: string, certBase64: string): Promise<void>;
  deleteIdentity(alias: string): Promise<void>;
  secretGet(key: string): Promise<string | null>;
  secretSet(key: string, value: string): Promise<void>;
  secretRemove(key: string): Promise<void>;
  randomBytes(count: number): string;

  tlsConnect(
    id: string,
    host: string,
    port: number,
    alias: string,
    pin: string | null,
    timeoutMs: number,
  ): Promise<void>;
  tlsWrite(id: string, dataBase64: string): Promise<void>;
  tlsClose(id: string): Promise<void>;
  tlsPeerCertificate(id: string): string | null;

  startDiscovery(serviceTypes: string[]): Promise<void>;
  stopDiscovery(): Promise<void>;

  addListener(
    event: 'onSocketData',
    listener: (e: { id: string; data: string }) => void,
  ): EventSubscription;
  addListener(
    event: 'onSocketClose',
    listener: (e: { id: string; code?: string; message?: string }) => void,
  ): EventSubscription;
  addListener(event: 'onDiscovery', listener: (e: NativeDiscoveryEvent) => void): EventSubscription;
}

export const SmartRemoteNative =
  requireOptionalNativeModule<SmartRemoteNativeModule>('SmartRemoteNative');
