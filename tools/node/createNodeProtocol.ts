import { AndroidTVProtocol } from '@/protocols/android-tv';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';

import { NodeFileKeyProvider, NodeFileSecretStore, nodeRandomBytes } from './NodeDevStore';
import { NodeTlsTransport } from './NodeTlsTransport';

/** Monta o mesmo AndroidTVProtocol do app, com transporte e armazenamento de Node. */
export function createNodeProtocol(host: string, opts: { autoReconnect?: boolean } = {}) {
  const keys = new NodeFileKeyProvider();
  const identity = new ClientIdentityService(keys, nodeRandomBytes, 'harness-client');
  const secrets = new NodeFileSecretStore();
  const protocol = new AndroidTVProtocol(
    { id: `harness:${host}`, host },
    {
      transportFactory: () => new NodeTlsTransport((alias) => keys.pem(alias)),
      identity,
      secrets,
      settings: { autoReconnect: opts.autoReconnect ?? false, connectTimeoutMs: 8000 },
    },
  );
  return { protocol, keys, identity, secrets };
}
