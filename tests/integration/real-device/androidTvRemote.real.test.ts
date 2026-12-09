/**
 * Testes contra a TCL real. Executados somente com TV_HOST definido e depois
 * de parear pelo harness (npm run harness -- pair <ip>):
 *   $env:TV_HOST="192.168.0.50"; npm run test:integration
 *
 * Um protocolo só é considerado funcional depois de passar aqui, nunca apenas
 * pelos testes com simulador.
 */
import { AndroidTVProtocol } from '@/protocols/android-tv';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';

import {
  NodeFileKeyProvider,
  NodeFileSecretStore,
  nodeRandomBytes,
} from '../../../tools/node/NodeDevStore';
import { NodeTlsTransport } from '../../../tools/node/NodeTlsTransport';
import { createNodeProtocol } from '../../../tools/node/createNodeProtocol';

const TV_HOST = process.env.TV_HOST;
const describeReal = TV_HOST ? describe : describe.skip;

describeReal(`Android TV Remote v2 em ${TV_HOST ?? '(TV_HOST não definido)'}`, () => {
  const host = TV_HOST!;

  it('já está pareada (rode o harness "pair" antes)', async () => {
    const { protocol } = createNodeProtocol(host);
    expect(await protocol.isPaired()).toBe(true);
  });

  it('conecta na 6466 e recebe fabricante, modelo e recursos da própria TV', async () => {
    const { protocol } = createNodeProtocol(host);
    await protocol.connect();
    try {
      const info = await protocol.getDeviceInfo();
      expect(info.manufacturer?.length).toBeGreaterThan(0);
      expect(info.model?.length).toBeGreaterThan(0);
      expect(protocol.getCapabilities().keys.size).toBeGreaterThan(0);
      console.log('TV real:', info, protocol.getCapabilities());
    } finally {
      await protocol.disconnect();
    }
  });

  it('mantém a conexão por 20 s respondendo aos pings da TV', async () => {
    const { protocol } = createNodeProtocol(host);
    await protocol.connect();
    try {
      await new Promise((r) => setTimeout(r, 20_000));
      expect(protocol.isConnected()).toBe(true);
    } finally {
      await protocol.disconnect();
    }
  });

  it('recusa conexão quando o certificado fixado não corresponde', async () => {
    const keys = new NodeFileKeyProvider();
    const wrongPins = new NodeFileSecretStore();
    const protocol = new AndroidTVProtocol(
      { id: `harness:${host}:pin-errado`, host },
      {
        transportFactory: () => new NodeTlsTransport((a) => keys.pem(a)),
        identity: new ClientIdentityService(keys, nodeRandomBytes, 'harness-client'),
        secrets: {
          ...wrongPins,
          get: async () => '00'.repeat(32),
          set: async () => undefined,
          remove: async () => undefined,
        },
        settings: { autoReconnect: false },
      },
    );
    await expect(protocol.connect()).rejects.toMatchObject({ code: 'CERTIFICATE_MISMATCH' });
  });

  it('reconecta após desconectar', async () => {
    const { protocol } = createNodeProtocol(host);
    await protocol.connect();
    await protocol.disconnect();
    await protocol.connect();
    expect(protocol.isConnected()).toBe(true);
    await protocol.disconnect();
  });
});
