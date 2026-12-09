/**
 * Composição dos serviços da plataforma. No iOS usa o módulo nativo; em
 * qualquer outro ambiente (web, Expo Go) retorna indisponível com o motivo.
 */
import { SmartRemoteNative } from '../../../modules/smart-remote-native';
import { TVProtocolFactory } from '@/protocols/core';
import { androidTvDescriptor } from '@/protocols/android-tv';
import type { DiscoveryService } from '@/services/discovery/DiscoveryService';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';
import type { SecretStore } from '@/services/security/ports';
import { base64ToBytes } from '@/utils/bytes';

import {
  IosBonjourDiscovery,
  IosKeyProvider,
  IosSecretStore,
  IosTlsTransport,
} from './iosServices';

export interface PlatformServices {
  factory: TVProtocolFactory;
  discovery: DiscoveryService;
  identity: ClientIdentityService;
  secrets: SecretStore;
}

export type PlatformAvailability =
  { available: true; services: PlatformServices } | { available: false; reason: string };

let cached: PlatformAvailability | undefined;

export interface ProtocolSettings {
  connectTimeoutMs: number;
}

let protocolSettings: ProtocolSettings = { connectTimeoutMs: 8000 };

/** Atualiza o tempo limite usado pelas próximas conexões. */
export function setProtocolSettings(settings: ProtocolSettings): void {
  protocolSettings = settings;
}

export function getPlatform(): PlatformAvailability {
  if (cached) return cached;
  const native = SmartRemoteNative;
  if (!native) {
    cached = {
      available: false,
      reason:
        'Comunicação com TVs requer o app instalado no iPhone (Development Build). No navegador e no Expo Go ela não está disponível.',
    };
    return cached;
  }
  const secrets = new IosSecretStore(native);
  const identity = new ClientIdentityService(new IosKeyProvider(native), (n) =>
    base64ToBytes(native.randomBytes(n)),
  );
  const factory = new TVProtocolFactory().register(
    androidTvDescriptor({
      transportFactory: () => new IosTlsTransport(native),
      identity,
      secrets,
      get settings() {
        return { connectTimeoutMs: protocolSettings.connectTimeoutMs };
      },
    }),
  );
  cached = {
    available: true,
    services: { factory, discovery: new IosBonjourDiscovery(native), identity, secrets },
  };
  return cached;
}
