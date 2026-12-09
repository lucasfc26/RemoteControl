import { Keyboard, Send, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors } from '@/constants/theme';

/** Envia texto para o campo ativo na TV (ex.: busca). */
export function TextInputSheet({
  visible,
  onClose,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    setSending(true);
    setError(undefined);
    try {
      await onSend(text);
      setText('');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/60"
      >
        <View className="gap-4 rounded-t-xl3 border border-white/10 bg-night-800 px-6 pb-10 pt-6">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-3">
              <Keyboard color={colors.electric} size={22} />
              <Text className="text-lg font-semibold text-ink">Teclado</Text>
            </View>
            <PressableScale
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar teclado"
            >
              <X color={colors.inkMuted} size={22} />
            </PressableScale>
          </View>
          <Text className="text-sm text-ink-muted">
            Abra um campo de texto na TV (ex.: busca) e digite aqui.
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder="Digite para enviar à TV"
            placeholderTextColor={colors.inkMuted}
            className="h-12 rounded-xl border border-white/10 bg-graphite px-4 text-base text-ink"
            onSubmitEditing={() => void send()}
            returnKeyType="send"
          />
          {error ? <Text className="text-sm text-danger">{error}</Text> : null}
          <Button
            label="Enviar"
            icon={Send}
            onPress={() => void send()}
            loading={sending}
            disabled={!text}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
