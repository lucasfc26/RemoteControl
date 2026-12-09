/** Portas documentadas pela comunidade para o Android TV Remote v2. */
export const PAIRING_PORT = 6467;
export const REMOTE_PORT = 6466;
export const ANDROID_TV_REMOTE_SERVICE = '_androidtvremote2._tcp';
export const GOOGLE_CAST_SERVICE = '_googlecast._tcp';

/** A TV envia ping a cada ~5 s; sem tráfego por 16 s a conexão é considerada perdida. */
export const INACTIVITY_TIMEOUT_MS = 16_000;

export const CLIENT_INFO = {
  model: 'iPhone',
  vendor: 'Apple',
  packageName: 'smart-remote',
  appVersion: '0.1.0',
  serviceName: 'com.lucasfc26.smartremote',
  clientName: 'Smart Remote',
} as const;
