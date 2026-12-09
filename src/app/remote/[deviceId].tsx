import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  CirclePlay,
  ChevronDown,
  ChevronUp,
  FastForward,
  Home,
  Info,
  Keyboard,
  ListVideo,
  Menu,
  Minus,
  Pause,
  Play,
  Plus,
  Power,
  Rewind,
  Settings2,
  SkipBack,
  SkipForward,
  Square,
  SlidersHorizontal,
  Tv2,
  VolumeX,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PairingSheet } from '@/components/devices/PairingSheet';
import { Banner } from '@/components/feedback/Banner';
import { DPad } from '@/components/remote/DPad';
import { RemoteButton } from '@/components/remote/RemoteButton';
import { Rocker } from '@/components/remote/Rocker';
import { TextInputSheet } from '@/components/remote/TextInputSheet';
import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { colors } from '@/constants/theme';
import { usePairingFlow } from '@/features/device-management/usePairingFlow';
import { useRemoteControl } from '@/features/remote-control/useRemoteControl';

export default function RemoteScreen() {
  const { deviceId } = useLocalSearchParams<{ deviceId: string }>();
  const { device, connection, caps, connected, handlers, sendText, reconnect, lastError } =
    useRemoteControl(deviceId);
  const pairing = usePairingFlow();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  if (!device) {
    return (
      <SafeAreaView className="flex-1 bg-night">
        <ScreenHeader title="TV não encontrada" />
        <View className="px-5">
          <Banner message="Esta TV não está mais cadastrada." />
        </View>
      </SafeAreaView>
    );
  }

  const state = connection.state;
  const busy = state === 'connecting' || state === 'reconnecting';
  const volumeCaption = connection.volume
    ? `${connection.volume.level}/${connection.volume.max}${connection.volume.muted ? ' · mudo' : ''}`
    : undefined;

  return (
    <SafeAreaView className="flex-1 bg-night" edges={['top']}>
      <ScreenHeader
        title={device.name}
        subtitle={[device.manufacturer, device.model].filter(Boolean).join(' · ') || device.host}
        right={
          <PressableScale
            onPress={() =>
              router.push({ pathname: '/devices/[deviceId]', params: { deviceId: device.id } })
            }
            accessibilityRole="button"
            accessibilityLabel="Configurações da TV"
          >
            <View className="h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-graphite">
              <SlidersHorizontal color={colors.ink} size={20} />
            </View>
          </PressableScale>
        }
      />
      <ScrollView contentContainerClassName="gap-6 px-5 pb-16">
        <View className="flex-row items-center justify-between">
          <StatusPill state={state} />
          {busy ? <ActivityIndicator color={colors.electric} /> : null}
        </View>

        {state === 'pairing-required' ? (
          <View className="gap-3">
            <Banner
              title="Pareamento necessário"
              message="A TV ainda não reconhece este iPhone. Pareie para liberar o controle."
            />
            <Button label="Parear agora" onPress={() => void pairing.start(device)} />
          </View>
        ) : null}
        {state === 'error' ? (
          <View className="gap-3">
            <Banner
              tone="error"
              title="Sem conexão"
              message={connection.error ?? 'Não foi possível conectar à TV.'}
            />
            {connection.errorCode === 'CERTIFICATE_MISMATCH' ? (
              <Button label="Parear novamente" onPress={() => void pairing.start(device)} />
            ) : (
              <Button label="Reconectar" variant="secondary" onPress={reconnect} />
            )}
          </View>
        ) : null}
        {lastError && connected ? <Banner tone="error" message={lastError} /> : null}

        <View className="flex-row items-start justify-between">
          <RemoteButton
            remoteKey="POWER"
            label="Ligar/desligar"
            icon={Power}
            tone="danger"
            handlers={handlers}
            showLabel
          />
          <RemoteButton
            remoteKey="INPUT_SOURCE"
            label="Entrada"
            icon={Tv2}
            handlers={handlers}
            showLabel
          />
          <RemoteButton
            remoteKey="SETTINGS"
            label="Ajustes"
            icon={Settings2}
            handlers={handlers}
            showLabel
          />
          <View className="items-center gap-1.5">
            <PressableScale
              disabled={!connected || !caps?.textInput}
              onPress={() => setKeyboardOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={caps?.textInput ? 'Teclado' : 'Teclado (indisponível nesta TV)'}
            >
              <View className="h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-graphite-600">
                <Keyboard color={colors.ink} size={22} />
              </View>
            </PressableScale>
            <Text className="text-[11px] text-ink-muted">Teclado</Text>
          </View>
        </View>

        <DPad handlers={handlers} />

        <View className="flex-row justify-evenly">
          <RemoteButton
            remoteKey="BACK"
            label="Voltar"
            icon={ArrowLeft}
            handlers={handlers}
            showLabel
          />
          <RemoteButton remoteKey="HOME" label="Início" icon={Home} handlers={handlers} showLabel />
          <RemoteButton remoteKey="MENU" label="Menu" icon={Menu} handlers={handlers} showLabel />
        </View>

        <View className="flex-row items-stretch justify-between gap-3">
          <Rocker
            label="Vol"
            upKey="VOLUME_UP"
            downKey="VOLUME_DOWN"
            upIcon={Plus}
            downIcon={Minus}
            handlers={handlers}
            caption={volumeCaption}
          />
          <View className="flex-1 justify-center gap-3 rounded-xl2 border border-white/10 bg-graphite p-3">
            <View className="flex-row justify-evenly">
              <RemoteButton
                remoteKey="REWIND"
                label="Retroceder"
                icon={Rewind}
                size="sm"
                handlers={handlers}
                repeatable
              />
              <RemoteButton
                remoteKey="PLAY_PAUSE"
                label="Reproduzir/pausar"
                icon={CirclePlay}
                size="sm"
                tone="accent"
                handlers={handlers}
              />
              <RemoteButton
                remoteKey="FAST_FORWARD"
                label="Avançar"
                icon={FastForward}
                size="sm"
                handlers={handlers}
                repeatable
              />
            </View>
            <View className="flex-row justify-evenly">
              <RemoteButton
                remoteKey="PREVIOUS"
                label="Anterior"
                icon={SkipBack}
                size="sm"
                handlers={handlers}
              />
              <RemoteButton
                remoteKey="STOP"
                label="Parar"
                icon={Square}
                size="sm"
                handlers={handlers}
              />
              <RemoteButton
                remoteKey="NEXT"
                label="Próximo"
                icon={SkipForward}
                size="sm"
                handlers={handlers}
              />
            </View>
          </View>
          <Rocker
            label="Canal"
            upKey="CHANNEL_UP"
            downKey="CHANNEL_DOWN"
            upIcon={ChevronUp}
            downIcon={ChevronDown}
            handlers={handlers}
          />
        </View>

        <View className="flex-row justify-between">
          <RemoteButton remoteKey="PLAY" label="Play" icon={Play} handlers={handlers} showLabel />
          <RemoteButton
            remoteKey="PAUSE"
            label="Pausa"
            icon={Pause}
            handlers={handlers}
            showLabel
          />
          <RemoteButton
            remoteKey="MUTE"
            label="Mudo"
            icon={VolumeX}
            handlers={handlers}
            showLabel
          />
          <RemoteButton
            remoteKey="GUIDE"
            label="Guia"
            icon={ListVideo}
            handlers={handlers}
            showLabel
          />
          <RemoteButton remoteKey="INFO" label="Info" icon={Info} handlers={handlers} showLabel />
        </View>

        {connected && caps?.powerOnFromStandby === 'requires-tv-setting' ? (
          <Banner
            tone="info"
            message="Para ligar a TCL pelo app depois de desligada, ative na TV: Configurações › Sistema › Energia e consumo › Screenless service."
          />
        ) : null}
      </ScrollView>

      <TextInputSheet
        visible={keyboardOpen}
        onClose={() => setKeyboardOpen(false)}
        onSend={sendText}
      />
      <PairingSheet
        visible={!!pairing.device}
        tvName={device.name}
        phase={pairing.phase}
        error={pairing.error}
        onSubmit={(c) => void pairing.submit(c)}
        onRetry={() => void pairing.retry()}
        onCancel={() => void pairing.cancel()}
      />
    </SafeAreaView>
  );
}
