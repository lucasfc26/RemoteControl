# Smart Remote — Arquitetura

_Definida na Etapa 1 (09/12/2026). Versões finais fixadas na Etapa 3 (seção 4.1)._

## 1. Ambiente inspecionado (Windows, somente leitura)

| Item                               | Situação                      | Impacto                                                                  |
| ---------------------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| Windows 11 Pro (build 26300)       | OK                            | —                                                                        |
| PowerShell 5.1 (pwsh 7 ausente)    | OK                            | Comandos da documentação serão compatíveis com 5.1                       |
| Node 24.19.0 / npm 11.17           | OK                            | Atende o mínimo do Expo SDK 58 (Node 24.3+)                              |
| pnpm 11.22                         | presente                      | Vamos usar **npm** (menos atrito com Expo/EAS)                           |
| git 2.55                           | OK                            | —                                                                        |
| Python 3.12                        | OK                            | Opcional: ferramenta de diagnóstico mDNS                                 |
| Expo CLI / EAS CLI                 | ausentes                      | Não precisam de instalação global (`npx expo`, `npx eas-cli`)            |
| Android SDK / adb                  | ausentes                      | Irrelevante: alvo é iOS. ADB não será usado                              |
| JDK 26                             | presente                      | Irrelevante para iOS                                                     |
| Watchman                           | ausente                       | Não necessário no Windows                                                |
| Rede do PC                         | **Ethernet** (sem Wi-Fi)      | OK se o roteador for o mesmo da TV/iPhone                                |
| Firewall                           | ativo (Domain/Private/Public) | Pode bloquear Metro (8081) para o iPhone: regra de entrada ou `--tunnel` |
| Disco D:                           | 93 GB livres                  | OK                                                                       |
| Pasta `D:\Workspace\RemoteControl` | vazia, sem git                | Projeto começa do zero                                                   |

Não inspecionado (precisa ser confirmado por você): versão do macOS/Xcode no MacBook Air, versão do iOS do iPhone e se a conta Apple Developer é **gratuita ou paga** (ver seção 6).

## 2. Princípio central da arquitetura

> **Lógica de protocolo em TypeScript puro; nativo (Swift) só para o que o JavaScript não consegue fazer no iOS.**

Motivo: o protocolo Android TV Remote v2 é TLS + Protocol Buffers. Se a lógica (mensagens, pareamento, framing, keep-alive, fila de comandos) ficar em TS, ela:

- roda nos testes Jest no Windows;
- roda num **harness Node.js no Windows** conectado à TV real (Node tem `tls` nativo com certificado de cliente), validando o protocolo **antes** de existir build iOS;
- é reaproveitada pelos futuros adaptadores.

O Swift fica com: socket TLS com certificado de cliente (Network.framework), geração de chave/certificado e Keychain, e descoberta Bonjour (NWBrowser).

## 3. Camadas

```
UI (Expo Router + NativeWind)        src/app, src/components
   │ hooks
Estado (Zustand)                     src/store
   │
Features (casos de uso)              src/features/*  (discovery, management, remote-control, connection)
   │ interfaces
Domínio de protocolos                src/protocols/core   (TVRemoteProtocol, capacidades, RemoteKey, Factory)
   │
Adaptadores de plataforma            src/protocols/android-tv (v2), google-tv, tcl, samsung*, lg*, sony*
   │ portas (interfaces)
Infraestrutura                       src/services: Transport, Discovery, SecureStore, Storage, Permissions
   │
Implementações                       iOS: módulo Expo local em Swift   |   Node: harness/testes no Windows
```

\* Samsung/LG/Sony ficam só como esqueletos sem implementação até a TCL estar validada (regra 13).

### Portas (interfaces de infraestrutura)

- `SecureTransport`: `connect(host, port, clientIdentityRef, pinnedServerCert?)`, `write(bytes)`, `onData`, `onClose`, `close()`, e `getPeerCertificate()`.
  - `IosTlsTransport` → Swift (NWConnection + `sec_protocol_options_set_local_identity` + bloco de verificação com pinning).
  - `NodeTlsTransport` → `node:tls` (harness e testes de integração no Windows).
  - `MockTransport` → testes unitários.
- `DiscoveryService`: `browse(serviceTypes)` → eventos `found/lost`. iOS: NWBrowser. Node: lib mDNS só no harness.
- `CredentialStore`: identidade do cliente (chave + certificado) e certificado fixado da TV, no **Keychain**.
- `DeviceRepository`: metadados não sensíveis (nome, IP, modelo, protocolo, capacidades) em armazenamento local.

### Interfaces de protocolo

`TVRemoteProtocol` exatamente como na especificação, mais interfaces opcionais detectáveis em runtime:
`VolumeControl`, `ChannelControl`, `MediaControl`, `AppLauncher`, `TextInput`, `PowerControl`, `InputSourceControl`, `PairableProtocol` (startPairing/submitCode).
`TVCapabilities` é calculado a partir do que a TV declara (no v2, a TV envia um bitmask de recursos: KEY, IME, POWER, VOLUME, APP_LINK) **e** do que foi validado manualmente para o modelo. A UI só habilita botão com capacidade real.

### ProtocolFactory

Escolhe por **serviços detectados**, nunca pela marca: ex. `_androidtvremote2._tcp` → AndroidTVRemoteV2; no futuro `_roku`/ECP para TCL Roku, Tizen, webOS etc. O módulo `tcl/` só adiciona particularidades do modelo (ex.: aviso de "Screenless service", mapa de teclas validadas), delegando ao adaptador Android TV.

## 4. Stack e decisões de dependências

| Necessidade     | Escolha                                                                                          | Justificativa                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base            | Expo (SDK mais recente estável compatível com o restante, hoje 58 / RN 0.88) + Development Build | Exigido; módulos nativos                                                                                                                                                    |
| Navegação       | Expo Router                                                                                      | Exigido                                                                                                                                                                     |
| Estilo          | NativeWind **v4 estável**                                                                        | v5 ainda é pré-release ("not intended for production"). Se v4 não suportar o SDK 58, uso o SDK anterior. Decisão final verificada com `npx expo install --check` na Etapa 3 |
| Estado          | Zustand                                                                                          | Exigido                                                                                                                                                                     |
| Armazenamento   | `expo-sqlite` (kv-store)                                                                         | 1ª parte do Expo, sem dependência nativa extra; MMKV v4 exige Nitro Modules                                                                                                 |
| Segredos        | Keychain via módulo Swift próprio                                                                | A identidade TLS precisa existir como `SecIdentity` no Keychain; `expo-secure-store` não guarda certificados/identidades                                                    |
| Protobuf        | `@bufbuild/protobuf` + código gerado dos `.proto`                                                | TS puro, tipado, sem reflexão em runtime                                                                                                                                    |
| Animação/gestos | Reanimated + Gesture Handler                                                                     | Exigido; long-press com START_LONG/END_LONG                                                                                                                                 |
| Ícones          | lucide-react-native                                                                              | Exigido                                                                                                                                                                     |
| Validação       | Zod (dados persistidos e entrada manual de IP)                                                   | Exigido                                                                                                                                                                     |
| Haptics         | expo-haptics                                                                                     | Feedback tátil                                                                                                                                                              |
| Testes          | Jest (`jest-expo`)                                                                               | Exigido                                                                                                                                                                     |
| Nativo          | **Um** módulo Expo local `modules/smart-remote-native` (Swift)                                   | Transporte TLS, Keychain/certificados, Bonjour                                                                                                                              |

Rejeitadas: `react-native-androidtv-remote` (exige fork não mesclado de `react-native-tcp-sockets` via patch-package); `react-native-tcp-sockets` (não suporta identidade de cliente do Keychain); biblioteca Swift `AndroidTVRemoteControl` (MIT, ativa) fica como **referência** de implementação, mas colocaria a lógica em Swift, intestável no Windows. ADB: não viável a partir do iPhone e exige modo desenvolvedor; fora do escopo.

### 4.1 Versões instaladas (Etapa 3)

| Pacote                                   | Versão                                   |
| ---------------------------------------- | ---------------------------------------- |
| expo                                     | 58.1.x (React Native 0.88.2, React 19.3) |
| expo-router                              | 58.0.x                                   |
| typescript                               | 6.0 (strict + noUncheckedIndexedAccess)  |
| nativewind / tailwindcss                 | 4.2.7 / 3.4                              |
| react-native-reanimated / worklets       | 4.7.1 / 0.13                             |
| react-native-gesture-handler             | 3.3                                      |
| expo-sqlite                              | 58.0.x (kv-store para metadados)         |
| zustand / zod                            | 5.1 / 4.6                                |
| lucide-react-native (+ react-native-svg) | 1.89 / 15.16                             |
| jest / jest-expo                         | 30 / 58                                  |

Requisitos do Expo SDK 58: Node 22.13+ (ou 24.3+), iOS 16.4+, Xcode 26.4+.
`@bufbuild/protobuf` será adicionado só na Etapa 6, quando houver código que o use.

## 5. Estrutura de pastas (ajustes sobre a proposta)

Mantida a proposta da especificação, com estes ajustes:

- `src/app/remote/[deviceId].tsx` e `src/app/devices/details.tsx` → `src/app/devices/[deviceId]/settings.tsx` para seguir o padrão de rotas dinâmicas.
- `src/protocols/android-tv/` ganha `proto/` (`.proto` + gerados), `pairing/` e `remote/`.
- `native/ios/` → `modules/smart-remote-native/ios/` (padrão de módulo Expo local, compilado automaticamente no `prebuild`).
- `tools/atv-harness.ts` (+ `tools/node/`) → script Node para testar o protocolo contra a TV a partir do Windows.
- `.github/workflows/ci.yml` → regressão (`npm run check`) em Ubuntu e Windows a cada push e PR.
- `tests/integration/real-device/` → testes reais, desligados por padrão, ligados com variável `TV_HOST`.

## 6. Pontos de iOS que afetam o desenho

- `NSLocalNetworkUsageDescription` e `NSBonjourServices = ["_androidtvremote2._tcp"]` no `app.config.ts` (config plugin). Isso basta para o NWBrowser; **não** exige entitlement de multicast (TN3179).
- **SSDP exige o entitlement `com.apple.developer.networking.multicast`**, que precisa de solicitação aprovada pela Apple e conta paga. Por isso SSDP fica fora da v1 (não é necessário para a TCL). Interface `DiscoveryService` já permite adicioná-lo depois.
- Conta Apple gratuita: instala no seu iPhone, mas o app expira em 7 dias. Funciona para tudo da v1.
- Simulador iOS não reproduz a privacidade de rede local; testes reais só no iPhone.
- Conexões apenas em primeiro plano; ao ir para background o socket é fechado e reaberto ao voltar.

## 7. Fluxo de desenvolvimento

1. Windows: código, `tsc --noEmit`, Jest, lint.
2. Windows: UI pré-visualizada no navegador (`npx expo start --web`) com protocolo em modo "indisponível" (nunca simulando sucesso).
3. Windows: harness Node conversa com a TCL de verdade (pareamento + teclas) — **primeira validação real**.
4. Mac: `npm ci`, `npx expo prebuild -p ios`, `pod install`, build no Xcode para o iPhone.
5. iPhone: Metro servido pelo Windows (ou Mac) para iterar a UI; testes reais do transporte Swift.
