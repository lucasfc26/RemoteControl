import { ChevronRight, Tv } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { GlassCard } from '@/components/ui/GlassCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { StatusPill } from '@/components/ui/StatusPill';
import { colors } from '@/constants/theme';
import type { ConnectionState, TVDevice } from '@/protocols/core';

export function DeviceCard({
  device,
  state,
  onPress,
}: {
  device: TVDevice;
  state: ConnectionState;
  onPress: () => void;
}) {
  const subtitle = [device.manufacturer, device.model].filter(Boolean).join(' · ') || device.host;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir controle de ${device.name}`}
      pressedScale={0.98}
    >
      <GlassCard className="flex-row items-center gap-4 p-4">
        <View className="h-14 w-14 items-center justify-center rounded-2xl bg-electric/15">
          <Tv color={colors.electric} size={26} strokeWidth={1.75} />
        </View>
        <View className="flex-1 gap-1.5">
          <Text numberOfLines={1} className="text-lg font-semibold text-ink">
            {device.name}
          </Text>
          <Text numberOfLines={1} className="text-sm text-ink-muted">
            {subtitle}
          </Text>
          <StatusPill
            state={device.paired || state !== 'disconnected' ? state : 'pairing-required'}
          />
        </View>
        <ChevronRight color={colors.inkMuted} size={20} />
      </GlassCard>
    </PressableScale>
  );
}
