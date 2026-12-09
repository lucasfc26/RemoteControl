import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração do app. Mantida em TypeScript para permitir comentários e
 * validação de tipos. As pastas ios/ e android/ são geradas por
 * `npx expo prebuild` (Continuous Native Generation) e não são versionadas.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Smart Remote',
  slug: 'smart-remote',
  version: '0.1.0',
  scheme: 'smartremote',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#05070D',
  platforms: ['ios', 'web'],
  ios: {
    // Troque pelo identificador da sua conta Apple se necessário.
    bundleIdentifier: 'com.lucasfc26.smartremote',
    supportsTablet: false,
    infoPlist: {
      // Exibido no alerta de "Rede Local" do iOS (TN3179).
      NSLocalNetworkUsageDescription:
        'O Smart Remote usa a rede local para encontrar e controlar suas televisões. Nenhum dado sai da sua rede.',
      // Serviços Bonjour procurados. Sem esta lista o iOS bloqueia a descoberta.
      NSBonjourServices: ['_androidtvremote2._tcp', '_googlecast._tcp'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  web: {
    favicon: './assets/favicon.png',
    output: 'single',
  },
  plugins: ['expo-router', 'expo-sqlite'],
  experiments: {
    typedRoutes: true,
  },
});
