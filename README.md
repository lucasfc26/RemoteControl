# Smart Remote

Controle remoto para Smart TVs no iPhone, direto pela rede local: sem backend, sem anúncios, sem telemetria.

Primeiro alvo: **TCL 50P635 V2 (Google TV)** via Android TV Remote Protocol v2. Arquitetura preparada para Samsung, LG e Sony.

> Status: **Etapa 3 concluída** (estrutura, dependências e ambiente). Ainda não há comunicação com a TV.

## Stack

Expo SDK 58 (Development Build) · React Native 0.88 · TypeScript strict · Expo Router · NativeWind · Zustand · expo-sqlite · Reanimated · Gesture Handler · Lucide · Zod · Jest. Camada nativa em Swift (módulo Expo local) a partir da Etapa 5.

## Comandos

```powershell
npm ci              # instalar
npm run check       # typecheck + lint + testes
npm run web         # ver a interface no navegador (Windows)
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
4. Interface e navegação
5. Descoberta de dispositivos
6. Protocolo real da TCL
7. Controle remoto e validação de cada comando
8. Testes, correções e documentação final
