# Desenvolvimento no Windows

Testado com: Windows 11, PowerShell 5.1, Node 24.19, npm 11.17, git 2.55.

## 1. Pré-requisitos

- Node.js 22.13+ ou 24.3+ (LTS). Versões ímpares (23, 25) não são suportadas pelo Expo SDK 58.
- Git.
- Não é preciso instalar Expo CLI ou EAS CLI globalmente: use `npx expo ...`.
- Se o PowerShell bloquear scripts (`npx.ps1 cannot be loaded`), rode uma vez:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

## 2. Obter o código e instalar dependências

```powershell
cd D:\Workspace
git clone https://github.com/lucasfc26/RemoteControl.git
cd RemoteControl
npm ci
```

Use `npm ci` (instala exatamente o `package-lock.json`). Para adicionar pacotes, use sempre `npx expo install <pacote>`, que escolhe a versão compatível com o SDK.

## 3. Verificações

```powershell
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (eslint-config-expo)
npm test            # testes unitários (Jest), sem TV
npm run check       # os três acima
npx expo-doctor     # diagnóstico de dependências e configuração
```

## 4. Ver a interface no Windows

O iOS não roda no Windows. Para iterar visualmente sobre a UI, use o navegador:

```powershell
npm run web
```

No navegador os módulos nativos (Bonjour, TLS, Keychain) não existem; a interface mostra esses recursos como indisponíveis, nunca simula sucesso.

## 5. Metro Bundler para o iPhone

Depois de instalar o Development Build no iPhone (ver `build-ios-macos.md`), você pode servir o JavaScript a partir do Windows:

```powershell
npm start
```

O iPhone precisa alcançar o PC na porta 8081. O PC está ligado por cabo e com firewall ativo, então:

1. Garanta que a rede do PC esteja como **Privada** (Configurações > Rede e Internet > Ethernet > Tipo de perfil de rede).
2. Crie a regra de entrada (PowerShell **como administrador**):

```powershell
New-NetFirewallRule -DisplayName "Expo Metro 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow -Profile Private
```

3. No app de desenvolvimento do iPhone, informe `http://<IP-do-PC>:8081` (descubra o IP com `ipconfig`).

Alternativa sem mexer no firewall: `npm run start:tunnel` (o Expo pedirá para instalar `@expo/ngrok`; o tráfego do bundle passa por um túnel externo, apenas durante o desenvolvimento).

## 6. Harness: testar o protocolo contra a TV real pelo PC

O mesmo código de protocolo do app roda no Node (TLS do Node no lugar do módulo Swift). Chave, certificado e pin da TV ficam em `%USERPROFILE%\.smart-remote-dev`.

```powershell
npm run harness -- discover                 # mDNS por 10 s
npm run harness -- pair 192.168.0.50        # digite o código de 6 caracteres exibido na TV
npm run harness -- info 192.168.0.50        # conecta e mostra recursos, volume e app atual
npm run harness -- key 192.168.0.50 HOME    # envia uma tecla (`--hold 1500` segura por 1,5 s)
npm run harness -- text 192.168.0.50 "ola"  # digita no campo de texto focado na TV
npm run harness -- forget 192.168.0.50      # apaga o pin salvo
```

O Windows pode pedir para liberar o Node no firewall na primeira descoberta; permita em redes **Privadas**.

## 7. Testes de integração com a TV

```powershell
$env:TV_HOST = "192.168.0.50"   # IP da TCL
npm run test:integration
Remove-Item Env:TV_HOST
```

Sem `TV_HOST` os testes reais são ignorados.
