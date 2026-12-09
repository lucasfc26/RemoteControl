import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { RemoteKey } from '@/protocols/core';

import { RemoteButton, type KeyHandlers } from './RemoteButton';

/** Controle vertical +/− (volume ou canal), com repetição ao segurar. */
export function Rocker({
  label,
  upKey,
  downKey,
  upIcon,
  downIcon,
  handlers,
  caption,
}: {
  label: string;
  upKey: RemoteKey;
  downKey: RemoteKey;
  upIcon: LucideIcon;
  downIcon: LucideIcon;
  handlers: KeyHandlers;
  caption?: string;
}) {
  return (
    <View className="items-center gap-2 rounded-xl2 border border-white/10 bg-graphite px-2 py-3">
      <RemoteButton
        remoteKey={upKey}
        label={`${label} +`}
        icon={upIcon}
        handlers={handlers}
        repeatable
      />
      <Text className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
        {label}
      </Text>
      {caption ? <Text className="text-[11px] text-ink-faint">{caption}</Text> : null}
      <RemoteButton
        remoteKey={downKey}
        label={`${label} −`}
        icon={downIcon}
        handlers={handlers}
        repeatable
      />
    </View>
  );
}
