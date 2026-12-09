import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { connectionManager } from '@/features/connection/ConnectionManager';
import type { DiscoveredTV } from '@/features/device-discovery/mergeDiscovered';
import { useHaptics } from '@/hooks/useHaptics';
import type { TVDevice } from '@/protocols/core';
import type { ProtocolError } from '@/protocols/core/errors';
import { getPlatform } from '@/services/platform';
import { useDeviceStore } from '@/store/deviceStore';

type Phase = 'starting' | 'awaiting-code' | 'verifying' | 'error';

export function newDeviceId(): string {
  return `tv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Converte uma TV encontrada no cadastro, escolhendo o protocolo pelos serviços. */
export function toDevice(tv: DiscoveredTV, existingId?: string): TVDevice | undefined {
  const platform = getPlatform();
  if (!platform.available) return undefined;
  const [descriptor] = platform.services.factory.detect(tv.services);
  if (!descriptor) return undefined;
  return {
    id: existingId ?? newDeviceId(),
    name: tv.name,
    host: tv.host,
    model: tv.model,
    platform: descriptor.platform,
    protocol: descriptor.id,
    services: tv.services,
    paired: false,
    createdAt: new Date().toISOString(),
  };
}

export function usePairingFlow() {
  const haptic = useHaptics();
  const upsert = useDeviceStore((s) => s.upsert);
  const [device, setDevice] = useState<TVDevice>();
  const [phase, setPhase] = useState<Phase>('starting');
  const [error, setError] = useState<string>();

  const start = useCallback(async (d: TVDevice) => {
    setDevice(d);
    setError(undefined);
    setPhase('starting');
    try {
      await connectionManager.startPairing(d);
      setPhase('awaiting-code');
    } catch (e) {
      setError((e as Error).message);
      setPhase('error');
    }
  }, []);

  const submit = useCallback(
    async (code: string) => {
      if (!device) return;
      setError(undefined);
      setPhase('verifying');
      try {
        await connectionManager.submitPairingCode(device, code);
        await upsert({ ...device, paired: true });
        haptic('success');
        setDevice(undefined);
        router.replace({ pathname: '/remote/[deviceId]', params: { deviceId: device.id } });
      } catch (e) {
        haptic('error');
        const err = e as ProtocolError;
        setError(err.message);
        // Código digitado errado: a sessão continua aguardando outro código.
        setPhase(
          err.code === 'INVALID_PAIRING_CODE' && !/recusou/.test(err.message)
            ? 'awaiting-code'
            : 'error',
        );
      }
    },
    [device, haptic, upsert],
  );

  const cancel = useCallback(async () => {
    if (device) await connectionManager.cancelPairing(device).catch(() => undefined);
    setDevice(undefined);
  }, [device]);

  return { device, phase, error, start, submit, cancel, retry: () => device && start(device) };
}
