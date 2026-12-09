import type { TVRemoteProtocol } from './TVRemoteProtocol';
import type { DetectedService, ProtocolId, TVDevice, TVPlatform } from './TVDevice';
import { UnsupportedDeviceError } from './errors';

/**
 * Descreve um protocolo registrado: quais serviços de rede o identificam e
 * como criar uma instância para uma TV.
 */
export interface ProtocolDescriptor {
  id: ProtocolId;
  /** Plataforma que este protocolo indica quando detectado. */
  platform: TVPlatform;
  /** Prioridade: maior vence quando mais de um protocolo combina. */
  priority: number;
  /** Retorna true se os serviços observados indicam este protocolo. */
  matches(services: readonly DetectedService[]): boolean;
  create(device: TVDevice): TVRemoteProtocol;
}

/**
 * Seleciona o protocolo pelos serviços detectados na TV, nunca pela marca.
 * Uma TCL pode ser Google TV, Android TV ou Roku; o que decide é o que ela anuncia.
 */
export class TVProtocolFactory {
  private readonly descriptors = new Map<ProtocolId, ProtocolDescriptor>();

  register(descriptor: ProtocolDescriptor): this {
    if (this.descriptors.has(descriptor.id)) {
      throw new Error(`Protocolo já registrado: ${descriptor.id}`);
    }
    this.descriptors.set(descriptor.id, descriptor);
    return this;
  }

  /** Protocolos compatíveis, do mais para o menos prioritário. */
  detect(services: readonly DetectedService[]): ProtocolDescriptor[] {
    return [...this.descriptors.values()]
      .filter((d) => d.matches(services))
      .sort((a, b) => b.priority - a.priority);
  }

  create(device: TVDevice): TVRemoteProtocol {
    const descriptor = this.descriptors.get(device.protocol);
    if (!descriptor) {
      throw new UnsupportedDeviceError(
        `Nenhuma implementação registrada para o protocolo "${device.protocol}".`,
      );
    }
    return descriptor.create(device);
  }

  registeredIds(): ProtocolId[] {
    return [...this.descriptors.keys()];
  }
}
