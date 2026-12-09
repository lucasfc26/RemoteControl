import { KeyRound, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors } from '@/constants/theme';
import {
  normalizePairingCode,
  PAIRING_CODE_REGEX,
} from '@/protocols/android-tv/crypto/pairingSecret';

type Phase = 'starting' | 'awaiting-code' | 'verifying' | 'error';

interface Props {
  visible: boolean;
  tvName: string;
  phase: Phase;
  error?: string;
  onSubmit: (code: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}

/** Fluxo de pareamento: orienta o usuário e recebe o código exibido na TV. */
export function PairingSheet(props: Props) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="slide"
      onRequestClose={props.onCancel}
    >
      {/* Montado a cada abertura: o código digitado começa vazio. */}
      {props.visible ? <PairingForm {...props} /> : null}
    </Modal>
  );
}

function PairingForm({ tvName, phase, error, onSubmit, onRetry, onCancel }: Props) {
  const [code, setCode] = useState('');
  const normalized = normalizePairingCode(code);
  const valid = PAIRING_CODE_REGEX.test(normalized);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-end bg-black/60"
    >
      <View className="gap-5 rounded-t-xl3 border border-white/10 bg-night-800 px-6 pb-10 pt-6">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-electric/15">
              <KeyRound color={colors.electric} size={20} />
            </View>
            <Text className="text-lg font-semibold text-ink">Parear com {tvName}</Text>
          </View>
          <PressableScale
            onPress={onCancel}
            accessibilityLabel="Cancelar pareamento"
            accessibilityRole="button"
          >
            <X color={colors.inkMuted} size={22} />
          </PressableScale>
        </View>

        {phase === 'starting' ? (
          <Text className="text-base leading-6 text-ink-muted">
            Conectando à TV… Um código de 6 caracteres vai aparecer na tela da televisão.
          </Text>
        ) : (
          <>
            <Text className="text-base leading-6 text-ink-muted">
              Digite o código de 6 caracteres (0–9 e A–F) exibido na TV.
            </Text>
            <TextInput
              value={code}
              onChangeText={(t) =>
                setCode(
                  t
                    .toUpperCase()
                    .replace(/[^0-9A-F]/gi, '')
                    .slice(0, 6),
                )
              }
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              maxLength={6}
              placeholder="A1B2C3"
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel="Código de pareamento"
              className="h-16 rounded-2xl border border-white/10 bg-graphite text-center text-3xl font-semibold tracking-[8px] text-ink"
              onSubmitEditing={() => valid && onSubmit(normalized)}
              editable={phase !== 'verifying'}
            />
          </>
        )}

        {error ? <Text className="text-sm text-danger">{error}</Text> : null}

        {phase === 'error' ? (
          <Button label="Tentar novamente" onPress={onRetry} />
        ) : (
          <Button
            label="Confirmar código"
            onPress={() => onSubmit(normalized)}
            disabled={!valid || phase === 'starting'}
            loading={phase === 'verifying'}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
