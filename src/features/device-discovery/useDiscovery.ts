import { useCallback, useEffect, useRef, useState } from 'react';

import { BONJOUR_SERVICE_TYPES } from '@/services/discovery/DiscoveryService';
import { getPlatform } from '@/services/platform';

import { mergeDiscovered, removeDiscovered, type DiscoveredTV } from './mergeDiscovered';

export function useDiscovery() {
  const [found, setFound] = useState<DiscoveredTV[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string>();
  const stopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const platform = getPlatform();

  const stop = useCallback(async () => {
    if (stopTimer.current) clearTimeout(stopTimer.current);
    setScanning(false);
    if (platform.available) await platform.services.discovery.stop().catch(() => undefined);
  }, [platform]);

  const start = useCallback(async () => {
    if (!platform.available) {
      setError(platform.reason);
      return;
    }
    setError(undefined);
    setFound([]);
    setScanning(true);
    try {
      await platform.services.discovery.start(BONJOUR_SERVICE_TYPES, (event) => {
        if (event.type === 'found')
          setFound((cur) => mergeDiscovered(cur, event.name, event.service));
        else if (event.type === 'lost')
          setFound((cur) => removeDiscovered(cur, event.name, event.serviceType));
        else {
          const code = (event.error as Error & { code?: string }).code;
          setError(
            code === 'LOCAL_NETWORK_DENIED'
              ? 'Permissão de Rede Local negada. Ative em Ajustes > Privacidade e Segurança > Rede Local > Smart Remote.'
              : event.error.message,
          );
        }
      });
      // Busca por tempo limitado, sem varrer a rede.
      stopTimer.current = setTimeout(() => void stop(), 15_000);
    } catch (e) {
      setError((e as Error).message);
      setScanning(false);
    }
  }, [platform, stop]);

  useEffect(() => {
    // Inicia fora do ciclo de render do efeito.
    const timer = setTimeout(() => void start(), 0);
    return () => {
      clearTimeout(timer);
      void stop();
    };
  }, [start, stop]);

  return { found, scanning, error, start, stop, available: platform.available };
}
