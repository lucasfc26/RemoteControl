import { router } from 'expo-router';
import { Plus, Settings, Tv } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeviceCard } from '@/components/devices/DeviceCard';
import { Banner } from '@/components/feedback/Banner';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors } from '@/constants/theme';
import { getPlatform } from '@/services/platform';
import { useConnectionStore } from '@/store/connectionStore';
import { useDeviceStore } from '@/store/deviceStore';

export default function HomeScreen() {
  const devices = useDeviceStore((s) => s.devices);
  const loaded = useDeviceStore((s) => s.loaded);
  const connections = useConnectionStore((s) => s.connections);
  const platform = getPlatform();

  return (
    <SafeAreaView className="flex-1 bg-night" edges={['top']}>
      <ScrollView contentContainerClassName="gap-6 px-5 pb-16 pt-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl border border-electric/40 bg-electric/15">
              <Tv color={colors.electric} size={22} strokeWidth={1.9} />
            </View>
            <Text className="text-lg font-semibold tracking-tight text-ink">Smart Remote</Text>
          </View>
          <PressableScale
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Configurações do app"
          >
            <View className="h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-graphite">
              <Settings color={colors.ink} size={20} />
            </View>
          </PressableScale>
        </View>

        <View className="gap-1">
          <Text className="text-3xl font-bold tracking-tight text-ink">Boas-vindas</Text>
          <Text className="text-base text-ink-muted">
            Controle suas TVs pela rede Wi-Fi, sem nuvem.
          </Text>
        </View>

        {!platform.available ? (
          <Banner tone="info" title="Modo de pré-visualização" message={platform.reason} />
        ) : null}

        <View className="gap-3">
          <Text className="text-sm font-semibold uppercase tracking-widest text-ink-faint">
            Suas televisões
          </Text>
          {loaded && devices.length === 0 ? (
            <GlassCard className="items-center gap-2 px-6 py-8">
              <Text className="text-base font-medium text-ink">Nenhuma TV cadastrada</Text>
              <Text className="text-center text-sm text-ink-muted">
                Procure TVs na rede ou adicione pelo endereço IP.
              </Text>
            </GlassCard>
          ) : null}
          {devices.map((d) => (
            <DeviceCard
              key={d.id}
              device={d}
              state={connections[d.id]?.state ?? 'disconnected'}
              onPress={() =>
                router.push({ pathname: '/remote/[deviceId]', params: { deviceId: d.id } })
              }
            />
          ))}
        </View>

        <Button
          label="Adicionar televisão"
          icon={Plus}
          onPress={() => router.push('/devices/discovery')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
