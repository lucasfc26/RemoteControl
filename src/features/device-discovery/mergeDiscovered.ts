import {
  ANDROID_TV_REMOTE_SERVICE,
  GOOGLE_CAST_SERVICE,
  REMOTE_PORT,
} from '@/protocols/android-tv/constants';
import type { DetectedService } from '@/protocols/core';

/** TV encontrada na rede, agrupando os serviços anunciados pelo mesmo IP. */
export interface DiscoveredTV {
  host: string;
  name: string;
  model?: string;
  services: DetectedService[];
  /** Há um protocolo implementado para os serviços vistos. */
  controllable: boolean;
}

/**
 * Agrupa anúncios mDNS por IP. O nome amigável e o modelo vêm do TXT do
 * Google Cast (fn, md) quando disponíveis; caso contrário, do nome do serviço.
 */
export function mergeDiscovered(
  current: readonly DiscoveredTV[],
  name: string,
  service: DetectedService,
): DiscoveredTV[] {
  const existing = current.find((d) => d.host === service.host);
  const services = existing
    ? [...existing.services.filter((s) => s.type !== service.type), service]
    : [service];
  const cast = services.find((s) => s.type === GOOGLE_CAST_SERVICE);
  const merged: DiscoveredTV = {
    host: service.host,
    name: cast?.txt?.fn || existing?.name || cleanServiceName(name),
    model: cast?.txt?.md || existing?.model,
    services,
    controllable: services.some((s) => s.type === ANDROID_TV_REMOTE_SERVICE),
  };
  return existing
    ? current.map((d) => (d.host === service.host ? merged : d))
    : [...current, merged];
}

export function removeDiscovered(
  current: readonly DiscoveredTV[],
  name: string,
  serviceType: string,
): DiscoveredTV[] {
  return current.flatMap((d) => {
    if (cleanServiceName(name) !== d.name && !d.services.some((s) => s.type === serviceType))
      return [d];
    const services = d.services.filter((s) => s.type !== serviceType);
    if (services.length === 0) return [];
    return [
      { ...d, services, controllable: services.some((s) => s.type === ANDROID_TV_REMOTE_SERVICE) },
    ];
  });
}

/** Cadastro manual: assume o Android TV Remote v2 na porta padrão (validado ao parear). */
export function manualCandidate(host: string, name = 'TV'): DiscoveredTV {
  return {
    host,
    name,
    services: [{ type: ANDROID_TV_REMOTE_SERVICE, host, port: REMOTE_PORT, source: 'manual' }],
    controllable: true,
  };
}

function cleanServiceName(name: string): string {
  // Google Cast anuncia "Modelo-<uuid>"; remove o sufixo técnico.
  return name.replace(/-[0-9a-f]{32}$/i, '').trim() || 'TV';
}
