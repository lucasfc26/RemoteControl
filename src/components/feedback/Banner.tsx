import { AlertTriangle, Info } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { colors } from '@/constants/theme';

export function Banner({
  tone = 'warning',
  title,
  message,
}: {
  tone?: 'warning' | 'info' | 'error';
  title?: string;
  message: string;
}) {
  const color =
    tone === 'error' ? colors.danger : tone === 'info' ? colors.electric300 : colors.warning;
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <View
      className="flex-row gap-3 rounded-2xl border border-white/10 bg-graphite/90 p-4"
      accessibilityRole="alert"
    >
      <Icon color={color} size={20} />
      <View className="flex-1 gap-1">
        {title ? <Text className="font-semibold text-ink">{title}</Text> : null}
        <Text className="text-sm leading-5 text-ink-muted">{message}</Text>
      </View>
    </View>
  );
}
