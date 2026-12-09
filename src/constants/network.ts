/** Valores padrão de rede. Ajustáveis nas configurações (Etapa 8). */
export const NETWORK_DEFAULTS = {
  connectTimeoutMs: 8000,
  commandTimeoutMs: 3000,
  /** Intervalo mínimo entre comandos repetidos (limitação de frequência). */
  minKeyIntervalMs: 80,
  reconnectBaseDelayMs: 1000,
  reconnectMaxDelayMs: 15000,
} as const;
