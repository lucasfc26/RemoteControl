import type { DetectedService } from '@/protocols/core';

/** Tipos de serviço Bonjour procurados (devem constar em NSBonjourServices). */
export const BONJOUR_SERVICE_TYPES = ['_androidtvremote2._tcp', '_googlecast._tcp'] as const;

export type DiscoveryEvent =
  | { type: 'found'; name: string; service: DetectedService }
  | { type: 'lost'; name: string; serviceType: string }
  | { type: 'error'; error: Error };

/** Porta de descoberta. Implementação iOS (NWBrowser) na Etapa 5. */
export interface DiscoveryService {
  start(serviceTypes: readonly string[], listener: (event: DiscoveryEvent) => void): Promise<void>;
  stop(): Promise<void>;
}
