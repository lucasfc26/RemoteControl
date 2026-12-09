/**
 * Enquadramento das mensagens: cada mensagem protobuf é precedida pelo seu
 * tamanho em varint ("length-delimited"), tanto no pareamento quanto no controle.
 * TCP não preserva limites de mensagem, então os bytes recebidos são acumulados
 * até que uma ou mais mensagens completas estejam disponíveis.
 */
import { concatBytes } from '@/utils/bytes';

import { decodeVarint, encodeVarint } from './wire';

/** Tamanho máximo aceito por mensagem (proteção contra dados corrompidos). */
export const MAX_MESSAGE_SIZE = 64 * 1024;

export function frame(message: Uint8Array): Uint8Array {
  return concatBytes(encodeVarint(message.length), message);
}

export class MessageDeframer {
  private buffer: Uint8Array = new Uint8Array(0);

  /** Adiciona bytes recebidos e retorna as mensagens completas. */
  push(chunk: Uint8Array): Uint8Array[] {
    this.buffer = this.buffer.length ? concatBytes(this.buffer, chunk) : chunk.slice();
    const messages: Uint8Array[] = [];
    let offset = 0;
    for (;;) {
      const len = decodeVarint(this.buffer, offset);
      if (!len) break;
      if (len.value < 0 || len.value > MAX_MESSAGE_SIZE) {
        this.buffer = new Uint8Array(0);
        throw new Error(`Tamanho de mensagem inválido: ${len.value}`);
      }
      const start = offset + len.length;
      const end = start + len.value;
      if (end > this.buffer.length) break;
      messages.push(this.buffer.slice(start, end));
      offset = end;
    }
    this.buffer = this.buffer.slice(offset);
    return messages;
  }

  get pendingBytes(): number {
    return this.buffer.length;
  }

  reset(): void {
    this.buffer = new Uint8Array(0);
  }
}
