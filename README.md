# Smart Remote

Controle remoto para Smart TVs no iPhone, direto pela rede local: sem backend, sem anúncios, sem telemetria.

Primeiro alvo: **TCL 50P635 V2 (Google TV)** via Android TV Remote Protocol v2. Arquitetura preparada para Samsung, LG e Sony.

> Status: **Etapas 1 a 6 implementadas.** Protocolo Android TV Remote v2 completo em TypeScript (pareamento, controle, TLS com pin), interface, descoberta Bonjour e módulo nativo Swift. Pendente: validação de cada comando na TCL real (Etapa 7) e primeira compilação do Swift no Mac.

## Stack

Expo SDK 58 (Development Build) · React Native 0.88 · TypeScript strict · Expo Router · NativeWind · Zustand · expo-sqlite · Reanimated · Gesture Handler · Lucide · Zod · Jest. Camada nativa em Swift (módulo Expo local em `modules/smart-remote-native`): TLS com certificado de cliente, Keychain e Bonjour.

## Comandos

```powershell
npm ci              # instalar
npm run check       # typecheck + lint + testes
npm run web         # ver a interface no navegador (Windows)
npm run harness -- discover          # procurar TVs pela rede, a partir do PC
npm run harness -- pair 192.168.x.y  # parear com a TV real (código na tela)
npm start           # Metro para o Development Build no iPhone
```

## Documentação

- [Arquitetura](docs/architecture.md)
- [Pesquisa de protocolos](docs/protocol-research.md)
- [Dispositivos suportados](docs/supported-devices.md)
- [Desenvolvimento no Windows](docs/development-windows.md)
- [Build iOS no macOS](docs/build-ios-macos.md)

## Etapas

1. ✅ Ambiente e arquitetura
2. ✅ Compatibilidade da TCL
3. ✅ Estrutura do projeto e dependências
4. ✅ Interface e navegação
5. ✅ Descoberta de dispositivos
6. ✅ Protocolo real da TCL (código pronto; aguardando pareamento com a TV real)
7. ⏳ Controle remoto e validação de cada comando
8. ⏳ Testes, correções e documentação final (CI de regressão ativo)
