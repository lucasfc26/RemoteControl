import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { colors } from '@/constants/theme';

import { PressableScale } from './PressableScale';

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3 px-5 pb-3 pt-2">
      <PressableScale
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Voltar"
      >
        <View className="h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-graphite">
          <ChevronLeft color={colors.ink} size={22} />
        </View>
      </PressableScale>
      <View className="flex-1">
        <Text numberOfLines={1} className="text-xl font-semibold text-ink">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-sm text-ink-muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
