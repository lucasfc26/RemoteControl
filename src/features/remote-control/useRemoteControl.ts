import { useCallback, useEffect, useMemo, useState } from 'react';

import type { KeyHandlers } from '@/components/remote/RemoteButton';
import { connectionManager } from '@/features/connection/ConnectionManager';
import { useHaptics } from '@/hooks/useHaptics';
import { hasTextInput, supportsKey, type RemoteKey } from '@/protocols/core';
import { useDeviceConnection } from '@/store/connectionStore';
import { useDeviceStore } from '@/store/deviceStore';

/** Liga a tela do controle ao protocolo: conexão, teclas, texto e erros. */
export function useRemoteControl(deviceId: string) {
  const device = useDeviceStore((s) => s.devices.find((d) => d.id === deviceId));
  const connection = useDeviceConnection(deviceId);
  const haptic = useHaptics();
  const [lastError, setLastError] = useState<string>();
  const connected = connection.state === 'connected';
  const caps = connected ? connection.capabilities : undefined;

  useEffect(() => {
    if (!device) return;
    void connectionManager.activate(device).catch(() => undefined);
    return () => {
      void connectionManager.deactivate(device.id);
    };
    // Reconecta só quando a TV muda, não a cada atualização do cadastro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device?.id]);

  const run = useCallback(
    (fn: () => Promise<void>) => {
      fn().catch((e: Error) => {
        haptic('error');
        setLastError(e.message);
      });
    },
    [haptic],
  );

  const handlers: KeyHandlers = useMemo(() => {
    const protocol = () => (device ? connectionManager.protocolFor(device) : undefined);
    return {
      isSupported: (key: RemoteKey) => connected && supportsKey(caps, key),
      press: (key) => {
        haptic(key === 'POWER' ? 'medium' : 'light');
        setLastError(undefined);
        run(async () => protocol()?.sendKey(key, 'SHORT'));
      },
      holdStart: caps?.longPress
        ? (key) => {
            haptic('medium');
            run(async () => protocol()?.sendKey(key, 'LONG_START'));
          }
        : undefined,
      holdEnd: caps?.longPress
        ? (key) => run(async () => protocol()?.sendKey(key, 'LONG_END'))
        : undefined,
    };
  }, [device, connected, caps, haptic, run]);

  const sendText = useCallback(
    async (text: string) => {
      if (!device) return;
      const protocol = connectionManager.protocolFor(device);
      if (!hasTextInput(protocol)) throw new Error('Entrada de texto não suportada.');
      await protocol.sendText(text);
      haptic('success');
    },
    [device, haptic],
  );

  const reconnect = useCallback(() => {
    if (device) run(() => connectionManager.connect(device));
  }, [device, run]);

  return {
    device,
    connection,
    caps,
    connected,
    handlers,
    sendText,
    reconnect,
    lastError,
    clearError: () => setLastError(undefined),
  };
}
