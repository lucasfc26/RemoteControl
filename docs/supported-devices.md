# Dispositivos suportados

| TV              | Plataforma                                            | Protocolo            | Status                                                                                                                                               |
| --------------- | ----------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| TCL 50P635 V2   | Google TV (Android TV 12, segundo ficha de varejista) | Android TV Remote v2 | **Em desenvolvimento.** App oficial Google TV controla a TV (confirmado pelo usuário em 09/12/2026). Nenhum comando validado pelo Smart Remote ainda |
| Samsung (Tizen) | —                                                     | —                    | Não iniciado                                                                                                                                         |
| LG (webOS)      | —                                                     | —                    | Não iniciado                                                                                                                                         |
| Sony Bravia     | —                                                     | —                    | Não iniciado                                                                                                                                         |

## Matriz de comandos — TCL 50P635 V2

Preenchida na Etapa 7 com resultado real de cada tecla (✅ funciona, ⚠️ depende do app/entrada, ❌ sem efeito). Hipóteses atuais em `protocol-research.md`, seção 4.

| Comando                        | KEYCODE           | Resultado   |
| ------------------------------ | ----------------- | ----------- |
| UP / DOWN / LEFT / RIGHT       | 19 / 20 / 21 / 22 | não testado |
| OK                             | 23                | não testado |
| BACK / HOME                    | 4 / 3             | não testado |
| MENU                           | 82                | não testado |
| VOLUME_UP / VOLUME_DOWN / MUTE | 24 / 25 / 164     | não testado |
| PLAY / PAUSE / PLAY_PAUSE      | 126 / 127 / 85    | não testado |
| STOP / REWIND / FAST_FORWARD   | 86 / 89 / 90      | não testado |
| NEXT / PREVIOUS                | 87 / 88           | não testado |
| CHANNEL_UP / CHANNEL_DOWN      | 166 / 167         | não testado |
| POWER (desligar / ligar)       | 26                | não testado |
| SETTINGS / GUIDE / INFO        | 176 / 172 / 165   | não testado |
| INPUT_SOURCE                   | 178               | não testado |
| Entrada de texto (IME)         | —                 | não testado |

## Configuração recomendada na TV

- **Configurações > Sistema > Energia e consumo > Screenless service: ativado** (necessário para ligar a TV pela rede).
- TV e iPhone na mesma rede Wi-Fi/LAN, sem isolamento de clientes no roteador.
