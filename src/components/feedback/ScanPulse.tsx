import { Radar } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/constants/theme';

function Ring({ delay, active }: { delay: number; active: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (active)
      t.set(
        withDelay(
          delay,
          withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1),
        ),
      );
    else {
      cancelAnimation(t);
      t.set(withTiming(0));
    }
  }, [active, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: active ? 0.55 * (1 - t.value) : 0,
    transform: [{ scale: 0.6 + t.value * 1.4 }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: 120,
          height: 120,
          borderRadius: 60,
          borderWidth: 1.5,
          borderColor: colors.electric,
        },
        style,
      ]}
    />
  );
}

/** Animação de busca na rede. */
export function ScanPulse({ active }: { active: boolean }) {
  return (
    <View
      className="h-44 items-center justify-center"
      accessibilityLabel={active ? 'Procurando televisões' : 'Busca parada'}
    >
      <Ring delay={0} active={active} />
      <Ring delay={730} active={active} />
      <Ring delay={1460} active={active} />
      <View className="h-20 w-20 items-center justify-center rounded-full border border-electric/40 bg-electric/15">
        <Radar color={colors.electric} size={34} />
      </View>
    </View>
  );
}
