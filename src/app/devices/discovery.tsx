import { CheckCircle2, CircleSlash, Plus, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PairingSheet } from '@/components/devices/PairingSheet';
import { Banner } from '@/components/feedback/Banner';
import { ScanPulse } from '@/components/feedback/ScanPulse';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { colors } from '@/constants/theme';
import { manualCandidate, type DiscoveredTV } from '@/features/device-discovery/mergeDiscovered';
import { useDiscovery } from '@/features/device-discovery/useDiscovery';
import { toDevice, usePairingFlow } from '@/features/device-management/usePairingFlow';
import { manualHostSchema } from '@/services/storage/deviceSchema';
import { useDeviceStore } from '@/store/deviceStore';

function serviceLabel(type: string): string {
  if (type === '_androidtvremote2._tcp') return 'Android TV Remote v2';
  if (type === '_googlecast._tcp') return 'Google Cast';
  return type;
}

export default function DiscoveryScreen() {
  const { found, scanning, error, start, available } = useDiscovery();
  const pairing = usePairingFlow();
  const devices = useDeviceStore((s) => s.devices);
  const [manualIp, setManualIp] = useState('');
  const [manualError, setManualError] = useState<string>();

  const choose = (tv: DiscoveredTV) => {
    const existing = devices.find((d) => d.host === tv.host);
    const device = toDevice(tv, existing?.id);
    if (device) void pairing.start(existing ? { ...existing, services: tv.services } : device);
  };

  const addManual = () => {
    const parsed = manualHostSchema.safeParse(manualIp.trim());
    if (!parsed.success) {
      setManualError(parsed.error.issues[0]?.message);
      return;
    }
    setManualError(undefined);
    choose(manualCandidate(parsed.data, `TV ${parsed.data}`));
  };

  return (
    <SafeAreaView className="flex-1 bg-night" edges={['top']}>
      <ScreenHeader title="Adicionar televisão" subtitle="Mesma rede Wi-Fi do iPhone" />
      <ScrollView contentContainerClassName="gap-5 px-5 pb-16" keyboardShouldPersistTaps="handled">
        <ScanPulse active={scanning} />
        <Text className="text-center text-sm text-ink-muted">
          {scanning
            ? 'Procurando TVs na rede local…'
            : found.length
              ? `${found.length} dispositivo(s) encontrado(s)`
              : 'Busca concluída.'}
        </Text>

        {error ? <Banner tone={available ? 'error' : 'info'} message={error} /> : null}

        {found.map((tv) => (
          <PressableScale
            key={tv.host}
            disabled={!tv.controllable}
            onPress={() => choose(tv)}
            pressedScale={0.98}
            accessibilityRole="button"
            accessibilityLabel={`Parear com ${tv.name}`}
          >
            <GlassCard className="gap-3 p-4">
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 text-lg font-semibold text-ink" numberOfLines={1}>
                  {tv.name}
                </Text>
                {tv.controllable ? (
                  <CheckCircle2 color={colors.success} size={20} />
                ) : (
                  <CircleSlash color={colors.inkMuted} size={20} />
                )}
              </View>
              <Text className="text-sm text-ink-muted">
                IP {tv.host}
                {tv.model ? ` · Modelo ${tv.model}` : ''}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {tv.services.map((s) => (
                  <View
                    key={s.type}
                    className="rounded-full border border-white/10 bg-night-800 px-3 py-1"
                  >
                    <Text className="text-xs text-ink-muted">
                      {serviceLabel(s.type)} :{s.port}
                    </Text>
                  </View>
                ))}
              </View>
              <Text className="text-xs text-ink-faint">
                {tv.controllable
                  ? 'Toque para parear.'
                  : 'Nenhum protocolo de controle compatível anunciado por este aparelho.'}
              </Text>
            </GlassCard>
          </PressableScale>
        ))}

        <Button
          label={scanning ? 'Procurando…' : 'Procurar novamente'}
          icon={RefreshCw}
          variant="secondary"
          onPress={() => void start()}
          disabled={scanning || !available}
        />

        <GlassCard className="gap-3 p-4">
          <Text className="text-base font-semibold text-ink">Adicionar pelo IP</Text>
          <Text className="text-sm text-ink-muted">
            Na TV: Configurações › Rede e Internet › sua rede › Endereço IP.
          </Text>
          <TextInput
            value={manualIp}
            onChangeText={setManualIp}
            placeholder="192.168.0.50"
            placeholderTextColor={colors.inkMuted}
            keyboardType="decimal-pad"
            autoCorrect={false}
            accessibilityLabel="Endereço IP da TV"
            className="h-12 rounded-xl border border-white/10 bg-night-800 px-4 text-base text-ink"
          />
          {manualError ? <Text className="text-sm text-danger">{manualError}</Text> : null}
          <Button
            label="Parear por IP"
            icon={Plus}
            onPress={addManual}
            disabled={!available || !manualIp}
          />
        </GlassCard>
      </ScrollView>

      <PairingSheet
        visible={!!pairing.device}
        tvName={pairing.device?.name ?? 'TV'}
        phase={pairing.phase}
        error={pairing.error}
        onSubmit={(c) => void pairing.submit(c)}
        onRetry={() => void pairing.retry()}
        onCancel={() => void pairing.cancel()}
      />
    </SafeAreaView>
  );
}
