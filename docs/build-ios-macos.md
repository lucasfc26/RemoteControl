# Build e instalação no iPhone (MacBook Air)

## 1. Requisitos (Expo SDK 58)

- macOS compatível com **Xcode 26.4 ou mais recente** (App Store).
- iPhone com **iOS 16.4+**.
- Node.js 22.13+ ou 24.3+. Sugestão: `brew install node@24` ou nvm.
- CocoaPods: `brew install cocoapods`.
- Conta Apple **gratuita** é suficiente para uso pessoal (limites na seção 5).

## 2. Primeira preparação

```bash
git clone https://github.com/lucasfc26/RemoteControl.git
cd RemoteControl
npm ci
npm run check
```

No Xcode: **Settings > Accounts > +** e entre com o seu Apple ID. Isso cria o "Personal Team".

No iPhone: **Ajustes > Privacidade e Segurança > Modo de Desenvolvedor** → ativar (o iPhone reinicia). Conecte o iPhone ao Mac por cabo e toque em "Confiar".

## 3. Gerar o projeto iOS e instalar

```bash
npm run prebuild:ios          # gera ios/ a partir de app.config.ts (não editar ios/ à mão)
npx expo run:ios --device     # compila, assina e instala no iPhone conectado
```

Se a assinatura falhar, abra `ios/SmartRemote.xcworkspace` no Xcode, selecione o target **SmartRemote > Signing & Capabilities**, marque _Automatically manage signing_, escolha o seu **Personal Team** e, se o identificador já existir, troque `ios.bundleIdentifier` em `app.config.ts` (ex.: `com.seunome.smartremote`) e rode `npm run prebuild:ios` de novo. Depois, ▶︎ Run com o iPhone selecionado.

Primeira execução: **Ajustes > Geral > VPN e Gerenciamento de Dispositivos** → confiar no seu certificado de desenvolvedor.

## 4. Dia a dia

- O app instalado é um **Development Build**: ele carrega o JavaScript do Metro (`npm start`, no Mac ou no Windows).
- Só é preciso recompilar no Xcode quando mudar código nativo (Swift), `app.config.ts` ou dependências com código nativo.
- Build independente do Metro (para usar a TV sem o computador): `npx expo run:ios --device --configuration Release`.

## 5. Limites da conta gratuita

- O app instalado **expira em 7 dias**; basta rodar a instalação de novo.
- Até 3 apps de desenvolvedor por dispositivo.
- Sem TestFlight/App Store e sem capacidades que exigem conta paga, como o entitlement de **multicast** (necessário apenas para SSDP, que está fora da v1).
- Bonjour (`NWBrowser`), TLS e Keychain funcionam normalmente.

## 6. Permissão de Rede Local

Na primeira busca de TVs o iOS mostra o alerta "Smart Remote gostaria de encontrar dispositivos na rede local". Se negar por engano: **Ajustes > Privacidade e Segurança > Rede Local > Smart Remote**. O simulador não reproduz esse alerta; teste sempre no iPhone.

## 7. Módulo nativo (Swift)

O código nativo fica em `modules/smart-remote-native/ios` e é incluído automaticamente pelo `npm run prebuild:ios` (autolinking de módulo Expo local):

- `TLSConnections.swift`: `NWConnection` com TLS, certificado de cliente do Keychain e verificação do certificado da TV pelo SHA-256 fixado no pareamento.
- `KeychainStore.swift`: chave RSA 2048 e certificado do app (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), pins e segredos.
- `BonjourDiscovery.swift`: `NWBrowser` para `_androidtvremote2._tcp` e `_googlecast._tcp`.

Esse Swift ainda não foi compilado (o container de desenvolvimento não tem Xcode). Se a primeira compilação falhar, copie a mensagem de erro do Xcode para que ela seja corrigida.
