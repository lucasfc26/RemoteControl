/**
 * Ferramenta de linha de comando para validar o protocolo com a TV real a
 * partir do Windows (ou macOS), usando exatamente o código TypeScript do app.
 *
 * Uso (PowerShell):
 *   npm run harness -- discover
 *   npm run harness -- pair 192.168.0.50
 *   npm run harness -- info 192.168.0.50
 *   npm run harness -- key 192.168.0.50 HOME
 *   npm run harness -- key 192.168.0.50 VOLUME_UP --hold 1500   (--long usa START/END_LONG)
 *   npm run harness -- text 192.168.0.50 "netflix"
 *   npm run harness -- forget 192.168.0.50
 */
import { promises as fs } from 'fs';
import * as path from 'path';
import * as readline from 'readline';

import { Bonjour } from 'bonjour-service';

import { ANDROID_TV_REMOTE_SERVICE, GOOGLE_CAST_SERVICE } from '@/protocols/android-tv';
import { REMOTE_KEYS, isRemoteKey } from '@/protocols/core';
import { manualHostSchema } from '@/services/storage/deviceSchema';

import { DEV_DIR } from './node/NodeDevStore';
import { createNodeProtocol } from './node/createNodeProtocol';

const [, , command, ...args] = process.argv;

function log(msg: string) {
  console.log(`[${new Date().toLocaleTimeString('pt-BR')}] ${msg}`);
}

function hostArg(): string {
  const host = args[0];
  const parsed = manualHostSchema.safeParse(host);
  if (!parsed.success) {
    console.error(`IP inválido: ${host ?? '(vazio)'}. ${parsed.error.issues[0]?.message ?? ''}`);
    process.exit(2);
  }
  return parsed.data;
}

function flag(name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

async function discover() {
  const seconds = Number(args[0] ?? 8);
  const bonjour = new Bonjour();
  log(`Procurando ${ANDROID_TV_REMOTE_SERVICE} e ${GOOGLE_CAST_SERVICE} por ${seconds}s...`);
  const seen = new Set<string>();
  for (const type of [ANDROID_TV_REMOTE_SERVICE, GOOGLE_CAST_SERVICE]) {
    const name = type.slice(1).split('._')[0]!;
    bonjour.find({ type: name, protocol: 'tcp' }, (svc) => {
      const key = `${type}|${svc.name}`;
      if (seen.has(key)) return;
      seen.add(key);
      const ipv4 = (svc.addresses ?? []).filter((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a));
      log(
        `${type}  "${svc.name}"  ${ipv4.join(', ') || svc.host}:${svc.port}  TXT=${JSON.stringify(svc.txt ?? {})}`,
      );
    });
  }
  await new Promise((r) => setTimeout(r, seconds * 1000));
  bonjour.destroy();
  if (seen.size === 0)
    log(
      'Nenhum serviço encontrado. Confira se o PC e a TV estão na mesma rede e se o firewall permite mDNS (UDP 5353).',
    );
}

async function readCode(): Promise<string> {
  const codeFile = path.join(DEV_DIR, 'pairing-code.txt');
  await fs.rm(codeFile, { force: true });
  if (process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const code = await new Promise<string>((r) => rl.question('Código exibido na TV: ', r));
    rl.close();
    return code;
  }
  log(`Aguardando o código no arquivo ${codeFile} (até 3 minutos)...`);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      const code = (await fs.readFile(codeFile, 'utf8')).trim();
      if (code) {
        await fs.rm(codeFile, { force: true });
        return code;
      }
    } catch {
      /* ainda não existe */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Tempo esgotado aguardando o código.');
}

async function pair() {
  const host = hostArg();
  const { protocol } = createNodeProtocol(host);
  protocol.onPairingPhase((p) => log(`pareamento: ${p}`));
  log(`Conectando em ${host}:6467...`);
  await protocol.startPairing();
  log('A TV deve estar mostrando um código de 6 caracteres.');
  for (let attempt = 1; attempt <= 3; attempt++) {
    const code = await readCode();
    try {
      await protocol.submitPairingCode(code);
      log('PAREADO com sucesso. Certificado da TV fixado.');
      return;
    } catch (e) {
      log(`Falhou: ${(e as Error).message}`);
      if ((e as { code?: string }).code !== 'INVALID_PAIRING_CODE' || attempt === 3) throw e;
    }
  }
}

async function withConnection<T>(
  fn: (p: ReturnType<typeof createNodeProtocol>['protocol']) => Promise<T>,
): Promise<T> {
  const host = hostArg();
  const { protocol } = createNodeProtocol(host);
  protocol.onStateChange((s, e) => log(`estado: ${s}${e ? ` (${e.message})` : ''}`));
  protocol.onPowerChange((on) => log(`TV ${on ? 'ligada' : 'em standby'}`));
  protocol.onVolumeChange((v) => log(`volume ${v.level}/${v.max}${v.muted ? ' (mudo)' : ''}`));
  await protocol.connect();
  try {
    return await fn(protocol);
  } finally {
    // Dá tempo de a TV processar o último comando antes de fechar.
    await new Promise((r) => setTimeout(r, 1500));
    await protocol.disconnect();
  }
}

async function info() {
  await withConnection(async (p) => {
    await new Promise((r) => setTimeout(r, 1500));
    const di = await p.getDeviceInfo();
    const caps = p.getCapabilities();
    log(
      `Fabricante: ${di.manufacturer ?? '?'}  Modelo: ${di.model ?? '?'}  Versão do serviço: ${di.softwareVersion ?? '?'}`,
    );
    log(
      `Recursos: teclas=${caps.keys.size > 0} longPress=${caps.longPress} texto=${caps.textInput} apps=${caps.appLaunch} volume=${caps.volumeState} energia=${caps.powerState}`,
    );
    log(`Ligada: ${String(p.isPoweredOn())}  Volume: ${JSON.stringify(p.getVolume())}`);
  });
}

async function key() {
  const name = args[1]?.toUpperCase();
  if (!isRemoteKey(name)) {
    console.error(`Tecla inválida. Use uma de: ${REMOTE_KEYS.join(', ')}`);
    process.exit(2);
  }
  const hold = Number(flag('hold') ?? 0);
  await withConnection(async (p) => {
    if (hold > 0 && args.includes('--long')) {
      // START_LONG/END_LONG nativo (na TCL deixou o volume preso: só para diagnóstico).
      await p.sendKey(name, 'LONG_START');
      await new Promise((r) => setTimeout(r, hold));
      await p.sendKey(name, 'LONG_END');
      log(`Enviado ${name} START_LONG/END_LONG por ${hold} ms`);
    } else if (hold > 0) {
      // Igual ao app: segurar = toques curtos repetidos a cada 180 ms.
      const until = Date.now() + hold;
      let n = 0;
      while (Date.now() < until) {
        await p.sendKey(name);
        n++;
        await new Promise((r) => setTimeout(r, 180));
      }
      log(`Enviado ${name} segurado por ${hold} ms (${n} repetições)`);
    } else {
      await p.sendKey(name);
      log(`Enviado ${name}`);
    }
  });
}

async function text() {
  const value = args[1] ?? '';
  await withConnection(async (p) => {
    log('Aguardando a TV informar um campo de texto ativo (abra a busca na TV)...');
    await new Promise((r) => setTimeout(r, 2000));
    await p.sendText(value);
    log(`Texto enviado: "${value}"`);
  });
}

async function forget() {
  const host = hostArg();
  const { protocol } = createNodeProtocol(host);
  await protocol.forgetPairing();
  log('Certificado fixado removido. Será preciso parear de novo.');
}

const commands: Record<string, () => Promise<void>> = { discover, pair, info, key, text, forget };

const run = command ? commands[command] : undefined;
if (!run) {
  console.log(
    'Comandos: discover [segundos] | pair <ip> | info <ip> | key <ip> <TECLA> [--hold ms] | text <ip> "texto" | forget <ip>',
  );
  process.exit(command ? 2 : 0);
} else {
  run()
    .then(() => process.exit(0))
    .catch((e: unknown) => {
      const err = e as { code?: string; message?: string };
      console.error(`ERRO${err.code ? ` [${err.code}]` : ''}: ${err.message ?? String(e)}`);
      process.exit(1);
    });
}
