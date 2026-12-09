import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import { useRef } from 'react';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/ui/PressableScale';
import { colors } from '@/constants/theme';
import type { RemoteKey } from '@/protocols/core';

import type { KeyHandlers } from './RemoteButton';

const SIZE = 248;
const OK_SIZE = 96;

function Arrow({
  k,
  label,
  Icon,
  style,
  handlers,
}: {
  k: RemoteKey;
  label: string;
  Icon: typeof ChevronUp;
  style: object;
  handlers: KeyHandlers;
}) {
  const supported = handlers.isSupported(k);
  const holding = useRef(false);
  return (
    <PressableScale
      disabled={!supported}
      accessibilityRole="button"
      accessibilityLabel={label}
      pressedScale={0.88}
      delayLongPress={350}
      onPress={() => !holding.current && handlers.press(k)}
      onLongPress={() => {
        if (handlers.holdStart) {
          holding.current = true;
          handlers.holdStart(k);
        }
      }}
      onPressOut={() => {
        if (holding.current) {
          holding.current = false;
          handlers.holdEnd?.(k);
        }
      }}
      style={[
        {
          position: 'absolute',
          width: 72,
          height: 72,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Icon color={colors.ink} size={30} strokeWidth={2.2} />
    </PressableScale>
  );
}

/** Direcional circular com OK central. Segurar uma seta repete o movimento. */
export function DPad({ handlers }: { handlers: KeyHandlers }) {
  const okSupported = handlers.isSupported('OK');
  return (
    <View
      style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2 }}
      className="items-center justify-center self-center border border-white/10 bg-graphite"
    >
      <Arrow k="UP" label="Cima" Icon={ChevronUp} style={{ top: 4 }} handlers={handlers} />
      <Arrow k="DOWN" label="Baixo" Icon={ChevronDown} style={{ bottom: 4 }} handlers={handlers} />
      <Arrow k="LEFT" label="Esquerda" Icon={ChevronLeft} style={{ left: 4 }} handlers={handlers} />
      <Arrow
        k="RIGHT"
        label="Direita"
        Icon={ChevronRight}
        style={{ right: 4 }}
        handlers={handlers}
      />
      <PressableScale
        disabled={!okSupported}
        onPress={() => handlers.press('OK')}
        accessibilityRole="button"
        accessibilityLabel="OK"
        pressedScale={0.9}
      >
        <View
          style={{
            width: OK_SIZE,
            height: OK_SIZE,
            borderRadius: OK_SIZE / 2,
            shadowColor: colors.electric,
            shadowOpacity: 0.45,
            shadowRadius: 18,
          }}
          className="items-center justify-center border border-electric/50 bg-electric/20"
        >
          <Text className="text-lg font-bold tracking-wider text-ink">OK</Text>
        </View>
      </PressableScale>
    </View>
  );
}
