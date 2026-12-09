import { Text, View } from 'react-native';

import type { ConnectionState } from '@/protocols/core';

const LABEL: Record<ConnectionState, string> = {
  disconnected: 'Desconectada',
  connecting: 'Conectando…',
  'pairing-required': 'Pareamento necessário',
  pairing: 'Pareando…',
  connected: 'Conectada',
  reconnecting: 'Reconectando…',
  error: 'Erro de conexão',
};

const COLOR: Record<ConnectionState, string> = {
  disconnected: '#596277',
  connecting: '#FFB547',
  'pairing-required': '#FFB547',
  pairing: '#FFB547',
  connected: '#2ED47A',
  reconnecting: '#FFB547',
  error: '#FF5A6A',
};

export function connectionLabel(state: ConnectionState): string {
  return LABEL[state];
}

export function StatusPill({ state }: { state: ConnectionState }) {
  return (
    <View
      className="flex-row items-center gap-2 self-start rounded-full border border-white/10 bg-night-800/80 px-3 py-1"
      accessibilityLabel={`Estado: ${LABEL[state]}`}
    >
      <View style={{ backgroundColor: COLOR[state] }} className="h-2 w-2 rounded-full" />
      <Text className="text-xs font-medium text-ink-muted">{LABEL[state]}</Text>
    </View>
  );
}
