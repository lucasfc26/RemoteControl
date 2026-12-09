# Android TV Remote Protocol v2

Status: **não implementado** (Etapa 6).

Protocolo usado pelo app oficial Google TV: TLS com certificado de cliente,
pareamento na porta 6467 (código hexadecimal de 6 caracteres na TV) e controle
na porta 6466, com mensagens Protocol Buffers. Detalhes e fontes em
`docs/protocol-research.md`.

Arquivos previstos: `AndroidTVProtocol.ts`, `AndroidTVConnection.ts`,
`AndroidTVDiscovery.ts`, `pairing/`, `remote/`, `proto/`, `keymap.ts`.
