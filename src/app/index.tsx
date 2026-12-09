import { Tv } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

/**
 * Tela inicial provisória da Etapa 3: confirma que Expo Router, NativeWind e
 * Lucide estão configurados. A Home completa é construída na Etapa 4.
 */
export default function HomeScreen() {
  return (
    <SafeAreaView className="flex-1 bg-night">
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <View className="h-20 w-20 items-center justify-center rounded-xl3 border border-graphite-500 bg-graphite">
          <Tv color={colors.electric} size={36} strokeWidth={1.75} />
        </View>
        <Text className="text-3xl font-semibold tracking-tight text-ink">Smart Remote</Text>
        <Text className="text-center text-base text-ink-muted">
          Nenhuma televisão cadastrada ainda.
        </Text>
      </View>
    </SafeAreaView>
  );
}
