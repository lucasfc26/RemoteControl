import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
  /** Escala ao pressionar. */
  pressedScale?: number;
};

/** Botão com feedback visual ao pressionar e soltar (escala + opacidade). */
export function PressableScale({
  children,
  style,
  pressedScale = 0.94,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPressIn={(e) => {
        scale.set(withTiming(pressedScale, { duration: 80 }));
        opacity.set(withTiming(0.85, { duration: 80 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, { damping: 14, stiffness: 260 }));
        opacity.set(withTiming(1, { duration: 120 }));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    >
      {/* Indisponível: esmaecido (a opacidade animada não sobrescreve este nível). */}
      <View style={disabled ? { opacity: 0.32 } : undefined}>{children}</View>
    </AnimatedPressable>
  );
}
