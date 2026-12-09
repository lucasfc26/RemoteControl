import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

import { PressableScale } from './PressableScale';

interface Props {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  icon: Icon,
  variant = 'primary',
  loading,
  disabled,
  accessibilityHint,
}: Props) {
  const bg =
    variant === 'primary'
      ? 'bg-electric'
      : variant === 'danger'
        ? 'bg-danger/15 border border-danger/40'
        : 'bg-graphite-600 border border-white/10';
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? colors.danger : colors.ink;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
    >
      <View className={`h-14 flex-row items-center justify-center gap-2 rounded-2xl px-5 ${bg}`}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : Icon ? (
          <Icon color={fg} size={20} strokeWidth={2} />
        ) : null}
        <Text style={{ color: fg }} className="text-base font-semibold">
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}
