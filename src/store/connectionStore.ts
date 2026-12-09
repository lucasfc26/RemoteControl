import { create } from 'zustand';

import type { ConnectionState, TVCapabilities, VolumeState } from '@/protocols/core';

export interface DeviceConnection {
  state: ConnectionState;
  error?: string;
  errorCode?: string;
  capabilities?: TVCapabilities;
  volume?: VolumeState;
  poweredOn?: boolean;
}

interface ConnectionStoreState {
  connections: Record<string, DeviceConnection>;
  patch(deviceId: string, patch: Partial<DeviceConnection>): void;
  clear(deviceId: string): void;
}

export const useConnectionStore = create<ConnectionStoreState>((set) => ({
  connections: {},
  patch(deviceId, patch) {
    set((s) => ({
      connections: {
        ...s.connections,
        [deviceId]: { state: 'disconnected', ...s.connections[deviceId], ...patch },
      },
    }));
  },
  clear(deviceId) {
    set((s) => {
      const next = { ...s.connections };
      delete next[deviceId];
      return { connections: next };
    });
  },
}));

const DISCONNECTED: DeviceConnection = Object.freeze({ state: 'disconnected' });

export function useDeviceConnection(deviceId: string | undefined): DeviceConnection {
  // Referência estável: um objeto novo a cada leitura faria o React re-renderizar sem fim.
  return useConnectionStore(
    (s) => (deviceId ? s.connections[deviceId] : undefined) ?? DISCONNECTED,
  );
}
