import type { TVCapabilities } from './TVCapabilities';

/** Plataforma de software detectada na TV (não confundir com a marca). */
export type TVPlatform =
  | 'android-tv'
  | 'google-tv'
  | 'roku'
  | 'tizen'
  | 'webos'
  | 'bravia'
  | 'unknown';

/** Identificador de protocolo implementado pelo app. */
export type ProtocolId = 'android-tv-remote-v2' | 'samsung-tizen' | 'lg-webos' | 'sony-bravia-ip';

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'pairing-required'
  | 'pairing'
  | 'connected'
  | 'reconnecting'
  | 'error';

/**
 * Serviço de rede efetivamente observado na TV (ex.: anúncio mDNS).
 * É a base para escolher o protocolo; nunca é inventado.
 */
export interface DetectedService {
  /** Ex.: "_androidtvremote2._tcp" */
  type: string;
  host: string;
  port: number;
  /** Registros TXT do mDNS, quando houver. */
  txt?: Readonly<Record<string, string>>;
  source: 'mdns' | 'ssdp' | 'manual';
}

/** Informações retornadas pela própria TV após conectar. */
export interface TVDeviceInfo {
  manufacturer?: string;
  model?: string;
  softwareVersion?: string;
  platform: TVPlatform;
}

/** TV cadastrada pelo usuário. Nada aqui é segredo (credenciais ficam no Keychain). */
export interface TVDevice {
  id: string;
  name: string;
  host: string;
  manufacturer?: string;
  model?: string;
  platform: TVPlatform;
  protocol: ProtocolId;
  services: DetectedService[];
  capabilities?: TVCapabilities;
  paired: boolean;
  createdAt: string;
  lastConnectedAt?: string;
}
