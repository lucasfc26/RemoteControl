/** Erros de domínio dos protocolos, para a UI mostrar mensagens específicas. */
export class ProtocolError extends Error {
  constructor(
    message: string,
    public readonly code: ProtocolErrorCode,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'ProtocolError';
  }
}

export type ProtocolErrorCode =
  | 'UNSUPPORTED_DEVICE'
  | 'UNSUPPORTED_COMMAND'
  | 'NOT_CONNECTED'
  | 'PAIRING_REQUIRED'
  | 'PAIRING_REJECTED'
  | 'INVALID_PAIRING_CODE'
  | 'CERTIFICATE_MISMATCH'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'LOCAL_NETWORK_DENIED';

export class UnsupportedDeviceError extends ProtocolError {
  constructor(message: string) {
    super(message, 'UNSUPPORTED_DEVICE');
    this.name = 'UnsupportedDeviceError';
  }
}
