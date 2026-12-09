import { z } from 'zod';

import { REMOTE_KEYS } from '@/protocols/core';

const ipv4 = z
  .string()
  .regex(
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/,
    'IPv4 inválido',
  );

/** Endereço digitado manualmente pelo usuário. Restrito a IPv4 privado (rede local). */
export const manualHostSchema = ipv4.refine(isPrivateIPv4, {
  message: 'Use um endereço da rede local (ex.: 192.168.x.x).',
});

export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  const [a, b] = parts;
  if (a === undefined || b === undefined) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export const detectedServiceSchema = z.object({
  type: z.string().min(1),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  txt: z.record(z.string(), z.string()).optional(),
  source: z.enum(['mdns', 'ssdp', 'manual']),
});

/** Formato persistido (capabilities.keys vira array). */
export const storedDeviceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  host: z.string().min(1),
  manufacturer: z.string().optional(),
  model: z.string().optional(),
  platform: z.enum(['android-tv', 'google-tv', 'roku', 'tizen', 'webos', 'bravia', 'unknown']),
  protocol: z.enum(['android-tv-remote-v2', 'samsung-tizen', 'lg-webos', 'sony-bravia-ip']),
  services: z.array(detectedServiceSchema),
  capabilities: z
    .object({
      keys: z.array(z.enum(REMOTE_KEYS)),
      longPress: z.boolean(),
      textInput: z.boolean(),
      appLaunch: z.boolean(),
      volumeState: z.boolean(),
      powerState: z.boolean(),
      powerOnFromStandby: z.enum(['supported', 'requires-tv-setting', 'unsupported', 'unknown']),
    })
    .optional(),
  paired: z.boolean(),
  createdAt: z.string(),
  lastConnectedAt: z.string().optional(),
});

export type StoredDevice = z.infer<typeof storedDeviceSchema>;
