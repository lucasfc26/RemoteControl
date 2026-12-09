import type { ProtocolDescriptor } from '@/protocols/core';

import { AndroidTVProtocol, type AndroidTVProtocolDeps } from './AndroidTVProtocol';
import { ANDROID_TV_REMOTE_SERVICE } from './constants';

export { AndroidTVProtocol, pinKey } from './AndroidTVProtocol';
export * from './constants';

/** Registro no TVProtocolFactory: detectado pelo serviço mDNS do Android TV Remote. */
export function androidTvDescriptor(deps: AndroidTVProtocolDeps): ProtocolDescriptor {
  return {
    id: 'android-tv-remote-v2',
    platform: 'google-tv',
    priority: 10,
    matches: (services) => services.some((s) => s.type === ANDROID_TV_REMOTE_SERVICE),
    create: (device) => new AndroidTVProtocol(device, deps),
  };
}
