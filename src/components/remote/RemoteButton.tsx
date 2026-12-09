import type { LucideIcon } from 'lucide-react-native';
import { useRef } from 'react';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/ui/PressableScale';
import { colors } from '@/constants/theme';
import type { RemoteKey } from '@/protocols/core';

export interface KeyHandlers {
  isSupported: (key: RemoteKey) => boolean;
  press: (key: RemoteKey) => void;
  /** Início/fim de pressionamento prolongado; undefined se o protocolo não suporta. */
  holdStart?: (key: RemoteKey) => void;
  holdEnd?: (key: RemoteKey) => void;
}

interface Props {
  remoteKey: RemoteKey;
  label: string;
  icon?: LucideIcon;
  handlers: KeyHandlers;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'accent' | 'danger';
  repeatable?: boolean;
  showLabel?: boolean;
}

/**
 * Botão de tecla. Toque curto envia SHORT; segurar (quando suportado e a
 * tecla é repetível) envia LONG_START e, ao soltar, LONG_END.
 * Teclas não suportadas ficam visivelmente desabilitadas.
 */
export function RemoteButton({
  remoteKey,
  label,
  icon: Icon,
  handlers,
  size = 'md',
  tone = 'default',
  repeatable,
  showLabel,
}: Props) {
  const supported = handlers.isSupported(remoteKey);
  const holding = useRef(false);
  const dim = size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-11 w-11' : 'h-14 w-14';
  const bg =
    tone === 'accent'
      ? 'bg-electric'
      : tone === 'danger'
        ? 'bg-danger/20 border border-danger/40'
        : 'bg-graphite-600 border border-white/10';
  const fg = tone === 'accent' ? '#fff' : tone === 'danger' ? colors.danger : colors.ink;
  const canHold = repeatable && handlers.holdStart && handlers.holdEnd;

  return (
    <View className="items-center gap-1.5">
      <PressableScale
        disabled={!supported}
        accessibilityRole="button"
        accessibilityLabel={supported ? label : `${label} (indisponível nesta TV)`}
        delayLongPress={350}
        onPress={() => {
          if (!holding.current) handlers.press(remoteKey);
        }}
        onLongPress={() => {
          if (!canHold) return;
          holding.current = true;
          handlers.holdStart!(remoteKey);
        }}
        onPressOut={() => {
          if (holding.current) {
            holding.current = false;
            handlers.holdEnd!(remoteKey);
          }
        }}
      >
        <View className={`${dim} items-center justify-center rounded-2xl ${bg}`}>
          {Icon ? (
            <Icon color={fg} size={size === 'sm' ? 18 : 22} strokeWidth={2} />
          ) : (
            <Text style={{ color: fg }} className="text-xs font-semibold">
              {label}
            </Text>
          )}
        </View>
      </PressableScale>
      {showLabel ? <Text className="text-[11px] text-ink-muted">{label}</Text> : null}
    </View>
  );
}
