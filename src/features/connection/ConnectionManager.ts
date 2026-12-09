/**
 * Mantém no máximo uma instância de protocolo por TV, reflete o estado no
 * connectionStore e respeita o ciclo de vida do iOS: ao ir para segundo plano
 * as conexões são encerradas (o iOS suspende sockets); ao voltar, reconecta a
 * TV que estava em uso.
 */
import { AppState, type AppStateStatus } from 'react-native';

import {
  hasPowerControl,
  hasVolumeControl,
  isPairable,
  type TVDevice,
  type TVRemoteProtocol,
} from '@/protocols/core';
import { ProtocolError } from '@/protocols/core/errors';
import { getPlatform, setProtocolSettings } from '@/services/platform';
import { useConnectionStore } from '@/store/connectionStore';
import { useDeviceStore } from '@/store/deviceStore';
import { useSettingsStore } from '@/store/settingsStore';

interface Entry {
  protocol: TVRemoteProtocol;
  unsubscribe: (() => void)[];
}

class ConnectionManager {
  private entries = new Map<string, Entry>();
  private activeDeviceId?: string;
  private appState: string | null | undefined = AppState.currentState;

  constructor() {
    AppState.addEventListener('change', (next) => void this.onAppState(next));
  }

  /** Protocolo da TV (criado sob demanda). Lança se a plataforma não suportar. */
  protocolFor(device: TVDevice): TVRemoteProtocol {
    const existing = this.entries.get(device.id);
    if (existing) return existing.protocol;
    const platform = getPlatform();
    if (!platform.available) throw new ProtocolError(platform.reason, 'UNSUPPORTED_DEVICE');
    setProtocolSettings({ connectTimeoutMs: useSettingsStore.getState().connectTimeoutMs });
    const protocol = platform.services.factory.create(device);
    const patch = (p: Parameters<ReturnType<typeof useConnectionStore.getState>['patch']>[1]) =>
      useConnectionStore.getState().patch(device.id, p);

    const unsubscribe = [
      protocol.onStateChange((state, error) => {
        patch({
          state,
          error: error?.message,
          errorCode: (error as ProtocolError | undefined)?.code,
          capabilities: protocol.getCapabilities(),
        });
        if (state === 'connected') void this.onConnected(device, protocol);
      }),
    ];
    if (hasVolumeControl(protocol))
      unsubscribe.push(protocol.onVolumeChange((volume) => patch({ volume })));
    if (hasPowerControl(protocol))
      unsubscribe.push(protocol.onPowerChange((poweredOn) => patch({ poweredOn })));
    this.entries.set(device.id, { protocol, unsubscribe });
    return protocol;
  }

  /** Marca a TV em uso (tela do controle aberta) e conecta. */
  async activate(device: TVDevice): Promise<void> {
    if (this.activeDeviceId && this.activeDeviceId !== device.id) {
      await this.disconnect(this.activeDeviceId);
    }
    this.activeDeviceId = device.id;
    await this.connect(device);
  }

  async deactivate(deviceId: string): Promise<void> {
    if (this.activeDeviceId === deviceId) this.activeDeviceId = undefined;
    await this.disconnect(deviceId);
  }

  async connect(device: TVDevice): Promise<void> {
    const protocol = this.protocolFor(device);
    try {
      await protocol.connect();
    } catch (e) {
      const err = e as ProtocolError;
      useConnectionStore.getState().patch(device.id, {
        state: err.code === 'PAIRING_REQUIRED' ? 'pairing-required' : 'error',
        error: err.message,
        errorCode: err.code,
      });
      throw e;
    }
  }

  async disconnect(deviceId: string): Promise<void> {
    await this.entries.get(deviceId)?.protocol.disconnect();
  }

  /** Remove a TV: desconecta, apaga segredos e o cadastro. */
  async forget(deviceId: string): Promise<void> {
    const entry = this.entries.get(deviceId);
    if (entry) {
      const protocol = entry.protocol as TVRemoteProtocol & { forgetPairing?: () => Promise<void> };
      await protocol.forgetPairing?.();
      await protocol.disconnect();
      entry.unsubscribe.forEach((u) => u());
      this.entries.delete(deviceId);
    } else {
      const platform = getPlatform();
      if (platform.available) await platform.services.secrets.remove(`android-tv.pin.${deviceId}`);
    }
    useConnectionStore.getState().clear(deviceId);
    await useDeviceStore.getState().remove(deviceId);
  }

  async startPairing(device: TVDevice): Promise<void> {
    const protocol = this.protocolFor(device);
    if (!isPairable(protocol))
      throw new ProtocolError('Este protocolo não usa pareamento.', 'UNSUPPORTED_COMMAND');
    await protocol.startPairing();
  }

  async submitPairingCode(device: TVDevice, code: string): Promise<void> {
    const protocol = this.protocolFor(device);
    if (!isPairable(protocol))
      throw new ProtocolError('Este protocolo não usa pareamento.', 'UNSUPPORTED_COMMAND');
    await protocol.submitPairingCode(code);
    await useDeviceStore.getState().update(device.id, { paired: true });
  }

  async cancelPairing(device: TVDevice): Promise<void> {
    const protocol = this.entries.get(device.id)?.protocol;
    if (protocol && isPairable(protocol)) await protocol.cancelPairing();
  }

  private async onConnected(device: TVDevice, protocol: TVRemoteProtocol): Promise<void> {
    const info = await protocol.getDeviceInfo();
    await useDeviceStore.getState().update(device.id, {
      manufacturer: info.manufacturer || device.manufacturer,
      model: info.model || device.model,
      platform: info.platform,
      paired: true,
      capabilities: protocol.getCapabilities(),
      lastConnectedAt: new Date().toISOString(),
    });
  }

  private async onAppState(next: AppStateStatus): Promise<void> {
    const prev = this.appState;
    this.appState = next;
    if (next === 'background') {
      await Promise.all(
        [...this.entries.values()].map((e) => e.protocol.disconnect().catch(() => undefined)),
      );
    } else if (next === 'active' && prev !== 'active' && this.activeDeviceId) {
      const device = useDeviceStore.getState().byId(this.activeDeviceId);
      if (device) await this.connect(device).catch(() => undefined);
    }
  }
}

export const connectionManager = new ConnectionManager();
