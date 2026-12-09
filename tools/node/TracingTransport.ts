import { MessageDeframer } from '@/protocols/android-tv/proto/framing';
import { decodeRemoteMessage } from '@/protocols/android-tv/proto/remoteMessages';
import type { SecureTransport } from '@/services/networking/SecureTransport';

/**
 * Envolve um transporte e imprime cada mensagem do canal de controle
 * (SMART_REMOTE_DEBUG=1). Só para diagnóstico no harness.
 */
export function withTrace(inner: SecureTransport, log: (line: string) => void): SecureTransport {
  const inbound = new MessageDeframer();
  const outbound = new MessageDeframer();
  const show = (dir: string, msgs: Uint8Array[]) => {
    for (const m of msgs) {
      let kind = '?';
      try {
        kind = JSON.stringify(decodeRemoteMessage(m));
      } catch {
        /* não é mensagem de controle (ex.: pareamento) */
      }
      log(`${dir} ${Buffer.from(m).toString('hex')}  ${kind}`);
    }
  };
  return {
    connect: (o) => inner.connect(o),
    close: () => inner.close(),
    getPeerCertificate: () => inner.getPeerCertificate(),
    onClose: (l) => inner.onClose(l),
    async write(data) {
      try {
        show('→', outbound.push(data));
      } catch {
        /* ignora */
      }
      return inner.write(data);
    },
    onData(listener) {
      return inner.onData((chunk) => {
        try {
          show('←', inbound.push(chunk));
        } catch {
          /* ignora */
        }
        listener(chunk);
      });
    },
  };
}
