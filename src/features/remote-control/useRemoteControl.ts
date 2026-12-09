import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { KeyHandlers } from '@/components/remote/RemoteButton';
import { connectionManager } from '@/features/connection/ConnectionManager';
import { useHaptics } from '@/hooks/useHaptics';
import { hasTextInput, supportsKey, type RemoteKey } from '@/protocols/core';
import { useDeviceConnection } from '@/store/connectionStore';
import { useDeviceStore } from '@/store/deviceStore';

const HOLD_REPEAT_MS = 180;
/** Segurança: nunca repete por mais de 8 s seguidos. */
const HOLD_SAFETY_MS = 8000;

/** Liga a tela do controle ao protocolo: conexão, teclas, texto e erros. */
export function useRemoteControl(deviceId: string) {
  const device = useDeviceStore((s) => s.devices.find((d) => d.id === deviceId));
  const connection = useDeviceConnection(deviceId);
  const haptic = useHaptics();
  const [lastError, setLastError] = useState<string>();
  const connected = connection.state === 'connected';
  const repeater = useRef<{ timer: ReturnType<typeof setInterval>; startedAt: number }>(undefined);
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

  const stopRepeat = useCallback(() => {
    if (repeater.current) clearInterval(repeater.current.timer);
    repeater.current = undefined;
  }, []);
  useEffect(() => stopRepeat, [stopRepeat]);
  useEffect(() => {
    if (!connected) stopRepeat();
  }, [connected, stopRepeat]);

  const handlers: KeyHandlers = useMemo(() => {
    const protocol = () => (device ? connectionManager.protocolFor(device) : undefined);
    return {
      isSupported: (key: RemoteKey) => connected && supportsKey(caps, key),
      press: (key) => {
        haptic(key === 'POWER' ? 'medium' : 'light');
        setLastError(undefined);
        run(async () => protocol()?.sendKey(key, 'SHORT'));
      },
      // Segurar = repetir toques curtos. Na TCL 50P635 o par START_LONG/END_LONG
      // deixou o volume "preso" até o fim (teste real, 2026-12-09); repetir SHORT
      // não depende de a TV registrar a soltura.
      holdStart: (key) => {
        haptic('medium');
        stopRepeat();
        const send = () => run(async () => protocol()?.sendKey(key, 'SHORT'));
        send();
        const startedAt = Date.now();
        repeater.current = {
          startedAt,
          timer: setInterval(() => {
            if (Date.now() - startedAt > HOLD_SAFETY_MS) stopRepeat();
            else send();
          }, HOLD_REPEAT_MS),
        };
      },
      holdEnd: () => stopRepeat(),
    };
  }, [device, connected, caps, haptic, run, stopRepeat]);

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
