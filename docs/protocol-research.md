# Pesquisa de protocolos — TCL 50P635 V2

_Pesquisa da Etapa 2 (09/12/2026). Atualizar com os resultados reais das Etapas 6 e 7._

Legenda: **[DOC]** documentado em fonte pública · **[COM]** documentado por projetos da comunidade (engenharia reversa, amplamente usado) · **[HIP]** hipótese ainda não testada na sua TV.

## 1. O aparelho

- [DOC] O 50P635 é uma TV **Google TV**, lançada em 2022 (série P63/P635). Página de suporte da TCL: "4K HDR Google TV". ([TCL Latin](https://www.tcl.com/latin/en/support/model/50p635), [TCL Ásia](https://www.tcl.com/asia/en/tvs/p635))
- [DOC] Ficha de varejista: Google TV sobre Android TV 12, Chromecast integrado, Wi-Fi 5 e Ethernet. ([aio.lv](https://aio.lv/en/product--tcl-50p635--5054808.md))
- [HIP] "V2" não aparece em nenhuma fonte encontrada. Provavelmente é revisão de hardware/painel, sem mudança de plataforma. Vamos confirmar em **Configurações > Sistema > Sobre** (modelo, versão do Android TV OS e do firmware).

## 2. Avaliação de cada mecanismo

| Mecanismo                                                              | Veredito                                                                               | Base                                                                                                                                                                                    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Android TV Remote Protocol v2** (o mesmo do app Google TV do iPhone) | **Principal.** Pareamento por código na tela, sem modo desenvolvedor                   | [COM] [androidtvremote2](https://github.com/tronikos/androidtvremote2), usado pela integração oficial do [Home Assistant](https://www.home-assistant.io/integrations/androidtv_remote/) |
| Android TV Remote Service                                              | É o serviço da TV que atende o v2; vem pré-instalado na maioria das Android/Google TVs | [DOC] Home Assistant                                                                                                                                                                    |
| Google TV Remote Protocol                                              | É o mesmo v2 (não é um protocolo separado)                                             | [COM]                                                                                                                                                                                   |
| Protocolo v1 / "Anymote" (porta 9551)                                  | Legado; não usar                                                                       | [COM]                                                                                                                                                                                   |
| **mDNS/Bonjour** `_androidtvremote2._tcp`                              | **Descoberta principal**                                                               | [COM] serviço usado pelo Home Assistant/androidtvremote2; [HIP] para este modelo                                                                                                        |
| mDNS `_googlecast._tcp`                                                | Secundário: confirma nome/modelo de TV com Chromecast integrado                        | [DOC] [Google Cast](https://developers.google.com/cast/docs/discovery)                                                                                                                  |
| SSDP / DIAL                                                            | Não necessário; no iOS exige entitlement de multicast aprovado pela Apple              | [DOC] [TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)                                                                          |
| ADB em rede                                                            | Descartado: exige modo desenvolvedor, não é controle remoto e não é viável no iPhone   | —                                                                                                                                                                                       |
| WebSocket / HTTP                                                       | Não há API WebSocket documentada para Google TV da TCL (isso é Samsung/LG)             | —                                                                                                                                                                                       |
| Wake-on-LAN                                                            | Não documentado para este modelo                                                       | [HIP]                                                                                                                                                                                   |

## 3. Como o protocolo v2 funciona [COM]

Fontes: [androidtvremote2](https://github.com/tronikos/androidtvremote2), [descrição do v2](<https://github.com/Aymkdn/assistant-freebox-cloud/wiki/Google-TV-(aka-Android-TV)-Remote-Control-(v2)>), [protocolo de pareamento do Google](https://android.googlesource.com/platform/external/google-tv-pairing-protocol/), [AndroidTVRemoteControl (Swift)](https://cocoapods.org/pods/AndroidTVRemoteControl).

**Pareamento — TCP 6467, TLS com certificado de cliente**

1. O app gera um par RSA + certificado X.509 autoassinado (uma vez por instalação) e o usa como certificado de cliente TLS.
2. Troca de mensagens protobuf com prefixo de tamanho: PairingRequest → Options (codificação hexadecimal, 6 símbolos) → Configuration. A TV mostra um **código hexadecimal de 6 caracteres**.
3. Segredo = SHA-256(módulo e expoente da chave do cliente, módulo e expoente da chave da TV, bytes dos últimos 4 caracteres do código). O 1º byte do hash deve bater com os 2 primeiros caracteres do código, o que detecta digitação errada.
4. A TV confirma. A partir daí, ela confia no certificado do cliente.

**Controle — TCP 6466, TLS com o mesmo certificado**

- A TV envia `remote_configure` com **fabricante, modelo e versão** e um bitmask de recursos: PING=1, KEY=2, IME=4, VOICE=8, POWER=32, VOLUME=64, APP_LINK=512. O app responde com a interseção.
- Teclas: `remote_key_inject` com código Android `KEYCODE_*` e direção SHORT, START_LONG ou END_LONG (permite pressionamento prolongado real).
- A TV envia ping a cada ~5 s e o app deve responder; sem tráfego por ~16 s considera-se a conexão perdida (base da detecção de desconexão).
- A TV informa estado ligado/desligado, nível/máximo/mudo do volume e app em primeiro plano.
- Texto: `remote_ime_batch_edit`. Abrir apps: `remote_app_link_launch_request` com deep link.

**Segurança (como cumprir "nunca aceitar certificado arbitrário")**
O certificado da TV é autoassinado, então não há cadeia de CA para validar. Proposta:

- No pareamento, a TV só é aceita se o hash do passo 3 conferir. Como o hash inclui a chave pública da TV e o código que só aparece na tela, isso **prova** que o certificado pertence à TV que você está olhando.
- O certificado da TV é então **fixado** (pinning) no Keychain. Conexões na 6466 com outro certificado são recusadas e a UI pede novo pareamento explicitamente.
- Chave privada do cliente e certificado da TV ficam só no Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`).

## 4. Mapa de comandos

Os códigos abaixo são constantes oficiais do Android ([KeyEvent](https://developer.android.com/reference/android/view/KeyEvent)) **[DOC]**. Se a TCL reage a cada um é **[HIP]** até o teste na Etapa 7.

| Comando                      | KEYCODE                                            | Expectativa na TCL                                                        |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------- |
| UP/DOWN/LEFT/RIGHT           | DPAD_UP 19 / DOWN 20 / LEFT 21 / RIGHT 22          | Alta confiança                                                            |
| OK                           | DPAD_CENTER 23                                     | Alta                                                                      |
| BACK / HOME                  | 4 / 3                                              | Alta                                                                      |
| MENU                         | 82                                                 | [HIP] pode não ter efeito no Google TV                                    |
| VOLUME_UP/DOWN/MUTE          | 24 / 25 / 164                                      | Alta (volume só por teclas; não há "definir nível" [COM] openHAB)         |
| PLAY / PAUSE                 | MEDIA_PLAY 126 / MEDIA_PAUSE 127 (+ PLAY_PAUSE 85) | Depende do app aberto                                                     |
| STOP / REWIND / FAST_FORWARD | 86 / 89 / 90                                       | Depende do app                                                            |
| NEXT / PREVIOUS              | 87 / 88                                            | Depende do app                                                            |
| CHANNEL_UP/DOWN              | 166 / 167                                          | [HIP] só com entrada de TV/Live TV                                        |
| POWER                        | 26                                                 | Desligar: alta. **Ligar: só com "Screenless service" ativo** (ver abaixo) |
| SETTINGS                     | 176                                                | [HIP]                                                                     |
| GUIDE                        | 172                                                | [HIP]                                                                     |
| INFO                         | 165                                                | [HIP]                                                                     |
| INPUT_SOURCE                 | TV_INPUT 178                                       | [HIP] pode abrir o seletor de entradas da TCL ou não fazer nada           |
| TEXT_INPUT                   | IME (bitmask 4)                                    | [HIP] teclados de fabricante podem conflitar; Gboard funciona [DOC] HA    |

## 5. Particularidades e requisitos da TV

- [DOC] **TCL fica inacessível depois de desligada**, a menos que você ative **Configurações > Sistema > Energia e consumo > Screenless service** (Home Assistant). Sem isso, POWER não liga a TV pela rede.
- [DOC] Se a TV não mostrar código ou pedir pareamento sempre: forçar parada e limpar dados do "Android TV Remote Service" em Configurações > Apps > Apps do sistema.
- [DOC] Algumas TVs desconectam a cada 15 s logo após o pareamento; reiniciar a TV costuma resolver.
- [DOC] Comandos não funcionam dentro do app Netflix.
- [DOC] Pré-requisito prático: se o **app Google TV oficial** no iPhone controla a TV, o protocolo v2 está disponível. **Confirmado pelo usuário em 09/12/2026** (o app oficial controla a TCL).
- [COM] Algumas versões antigas do Remote Service não mostram código; atualizar pela Play Store resolve (openHAB).

## 6. Riscos técnicos

1. **Geração de certificado X.509 no iOS**: a Apple não tem API para criar certificado. Será feito em Swift com codificação ASN.1/DER mínima (~150 linhas) ou com uma dependência pequena; decisão na Etapa 6.
2. **TLS com certificado de cliente no Network.framework**: suportado ([`sec_protocol_options_set_local_identity`]); é o mesmo caminho da lib Swift de referência.
3. O protocolo não é oficialmente documentado pelo Google para terceiros; uma atualização do Remote Service pode quebrar algo. Mitigação: isolamento no adaptador e testes reais.
4. NativeWind v5 é pré-release; usaremos v4 estável (ver Etapa 1).

## 7. Testes que proponho na sua TV antes/durante a Etapa 6

1. App Google TV oficial no iPhone controla a TV? (sim → v2 disponível)
2. Anotar Sobre: modelo exato, versão do Android TV OS, firmware.
3. Ativar "Screenless service".
4. Pelo Windows (Etapa 6): harness Node descobre `_androidtvremote2._tcp`, pareia, lê o `remote_configure` (fabricante/modelo/recursos reais) e envia cada tecla da tabela acima, registrando o resultado em `docs/supported-devices.md`.
