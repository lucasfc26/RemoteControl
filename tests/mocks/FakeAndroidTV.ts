/**
 * Simulador do lado TV do Android TV Remote v2 para testes automatizados.
 * Calcula o segredo de pareamento de forma independente (node:crypto) para
 * verificar a implementação do app. NÃO é usado pelo app e não prova que a
 * TCL real se comporta assim: isso só os testes reais comprovam.
 */
import { createHash, generateKeyPairSync, type KeyObject } from 'crypto';

import { frame, MessageDeframer } from '@/protocols/android-tv/proto/framing';
import { ProtoReader, ProtoWriter } from '@/protocols/android-tv/proto/wire';
import { base64ToBytes } from '@/utils/bytes';

import { MockTransport } from './MockTransport';

export function jwkModExp(key: KeyObject): { n: Uint8Array; e: Uint8Array } {
  const jwk = key.export({ format: 'jwk' });
  const b64url = (s: string) =>
    base64ToBytes(
      s
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(s.length / 4) * 4, '='),
    );
  return { n: b64url(jwk.n!), e: b64url(jwk.e!) };
}

const ok = (w: ProtoWriter) => w.uint(1, 2).uint(2, 200);

export interface FakeTvOptions {
  serverCertDer: Uint8Array;
  serverPublicKey: KeyObject;
  clientPublicKey: KeyObject;
  /** Código que a "TV" exibe (6 hex). Se omitido, calcula um válido. */
  code?: string;
  rejectSecret?: boolean;
}

/** Gera um código válido (o 1º byte coincide com o hash) para as chaves dadas. */
export function validCodeFor(client: KeyObject, server: KeyObject): string {
  const c = jwkModExp(client);
  const s = jwkModExp(server);
  for (let i = 0; i < 0x10000; i++) {
    const tail = Buffer.from([(i >> 8) & 255, i & 255]);
    const h = createHash('sha256')
      .update(c.n)
      .update(c.e)
      .update(s.n)
      .update(s.e)
      .update(tail)
      .digest();
    return (h[0]!.toString(16).padStart(2, '0') + tail.toString('hex')).toUpperCase();
  }
  throw new Error('inalcançável');
}

export function createPairingTv(opts: FakeTvOptions): MockTransport & { pairedSecret?: Buffer } {
  const deframer = new MessageDeframer();
  const t = new MockTransport({
    peerCertificate: opts.serverCertDer,
    onWrite: (tv, data) => {
      for (const msg of deframer.push(data)) {
        const r = new ProtoReader(msg);
        if (r.has(10))
          tv.deliver(
            frame(
              ok(new ProtoWriter())
                .message(11, (m) => m.string(1, 'TCL TV'))
                .finish(),
            ),
          );
        else if (r.has(20))
          tv.deliver(
            frame(
              ok(new ProtoWriter())
                .message(20, (m) => m.message(1, (e) => e.uint(1, 3).uint(2, 6)).uint(3, 1))
                .finish(),
            ),
          );
        else if (r.has(30))
          tv.deliver(
            frame(
              ok(new ProtoWriter())
                .message(31, () => undefined)
                .finish(),
            ),
          );
        else if (r.has(40)) {
          const secret = r.message(40)!.bytes(1)!;
          const c = jwkModExp(opts.clientPublicKey);
          const s = jwkModExp(opts.serverPublicKey);
          const code = opts.code ?? validCodeFor(opts.clientPublicKey, opts.serverPublicKey);
          const expected = createHash('sha256')
            .update(c.n)
            .update(c.e)
            .update(s.n)
            .update(s.e)
            .update(Buffer.from(code.slice(2), 'hex'))
            .digest();
          if (opts.rejectSecret || !expected.equals(Buffer.from(secret))) {
            tv.deliver(frame(new ProtoWriter().uint(1, 2).uint(2, 402).finish()));
          } else {
            (t as MockTransport & { pairedSecret?: Buffer }).pairedSecret = expected;
            tv.deliver(
              frame(
                ok(new ProtoWriter())
                  .message(41, (m) => m.bytes(1, expected))
                  .finish(),
              ),
            );
          }
        }
      }
    },
  });
  return t;
}

export interface RemoteTvOptions {
  features?: number;
  vendor?: string;
  model?: string;
  /** Atraso do remote_start após o set_active; null = nunca envia. */
  startDelayMs?: number | null;
  /** Como a TCL real: ignora teclas por este tempo após o remote_start. */
  ignoreKeysAfterStartMs?: number;
}

/** Lado TV do canal de controle: handshake, ping e registro das teclas recebidas. */
export function createRemoteTv(opts: RemoteTvOptions = {}) {
  const deframer = new MessageDeframer();
  const received: { keyCode: number; direction: number }[] = [];
  const pongs: number[] = [];
  /** Como a TV real: teclas antes do remote_start são ignoradas. */
  let started = false;
  const dropped: number[] = [];
  const t = new MockTransport({
    onConnect: (tv) => {
      tv.deliver(
        frame(
          new ProtoWriter()
            .message(1, (m) =>
              m.uint(1, opts.features ?? 622).message(2, (d) =>
                d
                  .string(1, opts.model ?? '50P635')
                  .string(2, opts.vendor ?? 'TCL')
                  .uint(3, 1)
                  .string(4, '1')
                  .string(5, 'com.google.android.tv.remote.service')
                  .string(6, '5.2.473254133'),
              ),
            )
            .finish(),
        ),
      );
    },
    onWrite: (tv, data) => {
      for (const msg of deframer.push(data)) {
        const r = new ProtoReader(msg);
        if (r.has(1))
          tv.deliver(frame(new ProtoWriter().message(2, (m) => m.uint(1, 622)).finish()));
        else if (r.has(2)) {
          const start = () => {
            const ignore = opts.ignoreKeysAfterStartMs ?? 0;
            if (ignore > 0) setTimeout(() => (started = true), ignore);
            else started = true;
            tv.deliver(frame(new ProtoWriter().message(40, (m) => m.bool(1, true)).finish()));
            tv.deliver(
              frame(
                new ProtoWriter()
                  .message(50, (m) => m.uint(6, 100).uint(7, 15).bool(8, false))
                  .finish(),
              ),
            );
          };
          const delay = opts.startDelayMs === undefined ? 0 : opts.startDelayMs;
          if (delay === 0) start();
          else if (delay !== null) setTimeout(start, delay);
        } else if (r.has(9)) pongs.push(r.message(9)!.uint(1));
        else if (r.has(10)) {
          const k = r.message(10)!;
          if (started) received.push({ keyCode: k.uint(1), direction: k.uint(2) });
          else dropped.push(k.uint(1));
        }
      }
    },
  });
  return Object.assign(t, { received, pongs, dropped });
}

export function generateRsa(): { publicKey: KeyObject; privateKey: KeyObject } {
  return generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 0x10001 });
}
