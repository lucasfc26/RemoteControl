import { router, useLocalSearchParams } from 'expo-router';
import { Check, RefreshCw, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner } from '@/components/feedback/Banner';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { colors } from '@/constants/theme';
import { connectionManager } from '@/features/connection/ConnectionManager';
import { REMOTE_KEYS } from '@/protocols/core';
import { useDeviceConnection } from '@/store/connectionStore';
import { useDeviceStore } from '@/store/deviceStore';

const PROTOCOL_LABEL: Record<string, string> = {
  'android-tv-remote-v2': 'Android TV Remote Protocol v2',
};

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <View className="flex-row justify-between gap-4 py-2.5">
      <Text className="text-sm text-ink-muted">{label}</Text>
      <Text className="flex-1 text-right text-sm font-medium text-ink" numberOfLines={2}>
        {value || '—'}
      </Text>
    </View>
  );
}

function Feature({ label, on }: { label: string; on: boolean }) {
  return (
    <View className="flex-row items-center gap-2 py-1.5">
      {on ? <Check color={colors.success} size={16} /> : <X color={colors.inkMuted} size={16} />}
      <Text className={on ? 'text-sm text-ink' : 'text-sm text-ink-faint'}>{label}</Text>
    </View>
  );
}

/** Recriado (key) quando o nome salvo muda, então o estado inicial nunca fica defasado. */
function NameEditor({ initial, onSave }: { initial: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= 60;
  return (
    <>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={60}
        className="h-12 rounded-xl border border-white/10 bg-night-800 px-4 text-base text-ink"
        accessibilityLabel="Nome personalizado"
      />
      <Button
        label="Salvar nome"
        variant="secondary"
        disabled={!valid || trimmed === initial}
        onPress={() => onSave(trimmed)}
      />
    </>
  );
}

export default function DeviceSettingsScreen() {
  const { deviceId } = useLocalSearchParams<{ deviceId: string }>();
  const device = useDeviceStore((s) => s.devices.find((d) => d.id === deviceId));
  const update = useDeviceStore((s) => s.update);
  const connection = useDeviceConnection(deviceId);
  const [busy, setBusy] = useState(false);

  if (!device) {
    return (
      <SafeAreaView className="flex-1 bg-night">
        <ScreenHeader title="TV removida" />
      </SafeAreaView>
    );
  }

  const caps = connection.capabilities ?? device.capabilities;

  const remove = () =>
    Alert.alert(
      'Remover televisão',
      `Remover "${device.name}"? O pareamento e o certificado guardados serão apagados.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => {
            void connectionManager.forget(device.id).then(() => router.dismissAll());
          },
        },
      ],
    );

  const reconnect = async () => {
    setBusy(true);
    try {
      await connectionManager.disconnect(device.id);
      await connectionManager.connect(device);
    } catch {
      /* estado e erro aparecem no cartão */
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-night" edges={['top']}>
      <ScreenHeader title="Configurações da TV" subtitle={device.name} />
      <ScrollView contentContainerClassName="gap-5 px-5 pb-16" keyboardShouldPersistTaps="handled">
        <GlassCard className="gap-3 p-4">
          <Text className="text-sm font-semibold uppercase tracking-widest text-ink-faint">
            Nome
          </Text>
          <NameEditor
            key={`${device.id}:${device.name}`}
            initial={device.name}
            onSave={(name) => void update(device.id, { name })}
          />
        </GlassCard>

        <GlassCard className="p-4">
          <StatusPill state={connection.state} />
          {connection.error ? (
            <Text className="mt-2 text-sm text-danger">{connection.error}</Text>
          ) : null}
          <View className="mt-2">
            <Row label="Fabricante" value={device.manufacturer} />
            <Row label="Modelo" value={device.model} />
            <Row label="Endereço IP" value={device.host} />
            <Row
              label="Plataforma"
              value={device.platform === 'google-tv' ? 'Google TV / Android TV' : device.platform}
            />
            <Row label="Protocolo" value={PROTOCOL_LABEL[device.protocol] ?? device.protocol} />
            <Row label="Pareada" value={device.paired ? 'Sim (certificado no Keychain)' : 'Não'} />
            <Row
              label="Última conexão"
              value={
                device.lastConnectedAt
                  ? new Date(device.lastConnectedAt).toLocaleString('pt-BR')
                  : undefined
              }
            />
          </View>
        </GlassCard>

        <GlassCard className="gap-1 p-4">
          <Text className="mb-1 text-sm font-semibold uppercase tracking-widest text-ink-faint">
            Recursos informados pela TV
          </Text>
          {caps ? (
            <>
              <Feature label="Teclas do controle" on={caps.keys.size > 0} />
              <Feature label="Pressionar e segurar" on={caps.longPress} />
              <Feature label="Teclado (entrada de texto)" on={caps.textInput} />
              <Feature label="Abrir apps" on={caps.appLaunch} />
              <Feature label="Nível de volume" on={caps.volumeState} />
              <Feature label="Estado ligado/desligado" on={caps.powerState} />
              <Text className="mt-2 text-xs text-ink-faint">
                Teclas enviadas: {REMOTE_KEYS.filter((k) => caps.keys.has(k)).length} de{' '}
                {REMOTE_KEYS.length}. O efeito de cada uma depende da TV e é registrado em
                docs/supported-devices.md.
              </Text>
            </>
          ) : (
            <Text className="text-sm text-ink-muted">Conecte-se à TV para ler os recursos.</Text>
          )}
        </GlassCard>

        {caps?.powerOnFromStandby === 'requires-tv-setting' ? (
          <Banner
            tone="info"
            message="Para ligar pela rede, ative na TV: Configurações › Sistema › Energia e consumo › Screenless service."
          />
        ) : null}

        <Button
          label="Reconectar"
          icon={RefreshCw}
          variant="secondary"
          loading={busy}
          onPress={() => void reconnect()}
        />
        <Button label="Remover televisão" icon={Trash2} variant="danger" onPress={remove} />
      </ScrollView>
    </SafeAreaView>
  );
}
