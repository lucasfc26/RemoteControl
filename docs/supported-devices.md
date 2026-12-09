# Dispositivos suportados

| TV              | Plataforma                                            | Protocolo            | Status                                                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TCL 50P635 V2   | Google TV (Android TV 12, segundo ficha de varejista) | Android TV Remote v2 | **Pareada e controlada** (09/12/2026, harness no Windows, serviço remoto 7.00.999235495). Navegação, volume, menus e canais validados; mídia validada no YouTube (exceto próximo/anterior); texto validado; liga/desliga pela rede validado |
| Samsung (Tizen) | —                                                     | —                    | Não iniciado                                                                                                                                                                                                                                |
| LG (webOS)      | —                                                     | —                    | Não iniciado                                                                                                                                                                                                                                |
| Sony Bravia     | —                                                     | —                    | Não iniciado                                                                                                                                                                                                                                |

## Matriz de comandos — TCL 50P635 V2

Preenchida na Etapa 7 com resultado real de cada tecla (✅ funciona, ⚠️ depende do app/entrada, ❌ sem efeito). Hipóteses atuais em `protocol-research.md`, seção 4.

| Comando                        | KEYCODE           | Resultado                                                                      |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------ |
| UP / DOWN / LEFT / RIGHT       | 19 / 20 / 21 / 22 | ✅ 09/12/2026                                                                  |
| OK                             | 23                | ✅ 09/12/2026                                                                  |
| BACK / HOME                    | 4 / 3             | ✅ 09/12/2026                                                                  |
| MENU                           | 82                | ✅ 09/12/2026                                                                  |
| VOLUME_UP / VOLUME_DOWN / MUTE | 24 / 25 / 164     | ✅ 09/12/2026 (segurar = toques repetidos)                                     |
| PLAY / PAUSE / PLAY_PAUSE      | 126 / 127 / 85    | ✅ 09/12/2026 (YouTube)                                                        |
| STOP / REWIND / FAST_FORWARD   | 86 / 89 / 90      | ✅ 09/12/2026 (YouTube)                                                        |
| NEXT / PREVIOUS                | 87 / 88           | ⚠️ sem efeito no YouTube (09/12/2026); depende do app                          |
| CHANNEL_UP / CHANNEL_DOWN      | 166 / 167         | ✅ 09/12/2026 (comando aceito)                                                 |
| POWER (desligar / ligar)       | 26                | ✅ desligar e ligar (09/12/2026), com a opção de rede em standby ativada na TV |
| SETTINGS / GUIDE / INFO        | 176 / 172 / 165   | ✅ 09/12/2026                                                                  |
| INPUT_SOURCE                   | 178               | ✅ 09/12/2026                                                                  |
| Entrada de texto (IME)         | —                 | ✅ 09/12/2026 (busca do Google TV)                                             |

## Particularidades observadas na TCL 50P635 (teste real)

- A TV ignora uma tecla enviada no mesmo instante do `remote_start`. O app espera o `remote_start` e mais 400 ms antes da primeira tecla (com 250 ms ou mais, todas aplicadas).
- `START_LONG`/`END_LONG` em VOLUME_DOWN deixou o volume descendo até 0: a TV não registrou a soltura. "Segurar" no app repete toques curtos a cada 180 ms (limite de 8 s).
- Texto: o RemoteImeObject é {start=1, end=2, value=3} e o `field_counter` vem do `remote_ime_key_inject` (ex.: 167). A TV confirma devolvendo o campo preenchido.
- A TV anuncia features 639; o app negocia 615 (sem voz).
- A TV responde a cada tecla de volume com `remote_set_volume_level` em ~20-40 ms, útil para confirmar que o comando foi aplicado.

- Após desligar, a TV fica ~15-30 s fora da rede antes de voltar em standby (porta 6466 e ping); só então aceita POWER para ligar.
- Sem a opção de rede em standby, a TV sai da rede ao desligar e não pode ser ligada pelo app.

## Configuração recomendada na TV

- **Configurações > Sistema > Energia e consumo > Screenless service: ativado** (necessário para ligar a TV pela rede).
- TV e iPhone na mesma rede Wi-Fi/LAN, sem isolamento de clientes no roteador.
