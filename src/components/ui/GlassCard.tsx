import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';

/** Superfície grafite translúcida com borda sutil (efeito glass discreto). */
export function GlassCard({
  children,
  className = '',
  ...rest
}: ViewProps & { children: ReactNode; className?: string }) {
  return (
    <View
      className={`rounded-xl2 border border-white/10 bg-graphite/80 ${className}`}
      style={{
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      }}
      {...rest}
    >
      {children}
    </View>
  );
}
