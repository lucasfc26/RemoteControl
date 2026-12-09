import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

/** Feedback tátil leve, respeitando a configuração do usuário. */
export function useHaptics() {
  const enabled = useSettingsStore((s) => s.hapticsEnabled);
  return useCallback(
    (kind: 'light' | 'medium' | 'selection' | 'success' | 'error' = 'light') => {
      if (!enabled || Platform.OS === 'web') return;
      const run =
        kind === 'selection'
          ? Haptics.selectionAsync()
          : kind === 'success'
            ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
            : kind === 'error'
              ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
              : Haptics.impactAsync(
                  kind === 'medium'
                    ? Haptics.ImpactFeedbackStyle.Medium
                    : Haptics.ImpactFeedbackStyle.Light,
                );
      run.catch(() => undefined);
    },
    [enabled],
  );
}
