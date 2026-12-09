import Constants from 'expo-constants';
import { ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassCard } from '@/components/ui/GlassCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { colors } from '@/constants/theme';
import { useSettingsStore } from '@/store/settingsStore';

const TIMEOUTS = [5000, 8000, 12000, 20000];

export default function SettingsScreen() {
  const { hapticsEnabled, connectTimeoutMs, update } = useSettingsStore();

  return (
    <SafeAreaView className="flex-1 bg-night" edges={['top']}>
      <ScreenHeader title="Configurações" />
      <ScrollView contentContainerClassName="gap-5 px-5 pb-16">
        <GlassCard className="flex-row items-center justify-between p-4">
          <View className="flex-1 gap-1 pr-4">
            <Text className="text-base font-medium text-ink">Vibração ao tocar</Text>
            <Text className="text-sm text-ink-muted">Feedback tátil nos botões do controle.</Text>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={(v) => void update({ hapticsEnabled: v })}
            trackColor={{ true: colors.electric, false: colors.graphite500 }}
            accessibilityLabel="Vibração ao tocar"
          />
        </GlassCard>

        <GlassCard className="gap-3 p-4">
          <Text className="text-base font-medium text-ink">Tempo limite de conexão</Text>
          <Text className="text-sm text-ink-muted">Aumente se a rede Wi-Fi for lenta.</Text>
          <View className="flex-row gap-2">
            {TIMEOUTS.map((ms) => {
              const active = ms === connectTimeoutMs;
              return (
                <PressableScale
                  key={ms}
                  onPress={() => void update({ connectTimeoutMs: ms })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${ms / 1000} segundos`}
                  style={{ flex: 1 }}
                >
                  <View
                    className={`h-11 items-center justify-center rounded-xl border ${active ? 'border-electric bg-electric/20' : 'border-white/10 bg-night-800'}`}
                  >
                    <Text className={active ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      {ms / 1000}s
                    </Text>
                  </View>
                </PressableScale>
              );
            })}
          </View>
        </GlassCard>

        <GlassCard className="gap-2 p-4">
          <Text className="text-base font-medium text-ink">Privacidade</Text>
          <Text className="text-sm leading-5 text-ink-muted">
            O Smart Remote fala somente com as TVs da sua rede local. Não há servidores, contas,
            anúncios ou telemetria. Certificados de pareamento ficam no Keychain do iPhone.
          </Text>
        </GlassCard>

        <Text className="text-center text-xs text-ink-faint">
          Smart Remote {Constants.expoConfig?.version ?? ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
