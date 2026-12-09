import { AndroidTVProtocol } from '@/protocols/android-tv';
import { ClientIdentityService } from '@/services/security/ClientIdentityService';

import { NodeFileKeyProvider, NodeFileSecretStore, nodeRandomBytes } from './NodeDevStore';
import { NodeTlsTransport } from './NodeTlsTransport';
import { withTrace } from './TracingTransport';

const TRACE = process.env.SMART_REMOTE_DEBUG === '1';

/** Monta o mesmo AndroidTVProtocol do app, com transporte e armazenamento de Node. */
export function createNodeProtocol(host: string, opts: { autoReconnect?: boolean } = {}) {
  const keys = new NodeFileKeyProvider();
  const identity = new ClientIdentityService(keys, nodeRandomBytes, 'harness-client');
  const secrets = new NodeFileSecretStore();
  const protocol = new AndroidTVProtocol(
    { id: `harness:${host}`, host },
    {
      transportFactory: () => {
        const t = new NodeTlsTransport((alias) => keys.pem(alias));
        return TRACE ? withTrace(t, (l) => console.log(`[trace] ${l}`)) : t;
      },
      identity,
      secrets,
      settings: { autoReconnect: opts.autoReconnect ?? false, connectTimeoutMs: 8000 },
    },
  );
  return { protocol, keys, identity, secrets };
}
