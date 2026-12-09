/**
 * Leitura e criação de certificados X.509 RSA autoassinados.
 * A Apple não oferece API pública para criar certificados no iOS; por isso o
 * certificado é montado aqui e apenas a assinatura é feita pela chave privada
 * guardada no Keychain (via `ClientKeyProvider`).
 */
import {
  Tag,
  bitString,
  derNull,
  integerMagnitude,
  oid,
  readChildren,
  readNode,
  seq,
  set,
  smallInteger,
  time,
  tlv,
  unsignedInteger,
  utf8String,
} from './der';

const OID_RSA_ENCRYPTION = '1.2.840.113549.1.1.1';
const OID_SHA256_WITH_RSA = '1.2.840.113549.1.1.11';
const OID_COMMON_NAME = '2.5.4.3';

export interface RsaPublicKey {
  /** Módulo big-endian sem zero de sinal. */
  modulus: Uint8Array;
  /** Expoente big-endian sem zero de sinal (normalmente 01 00 01). */
  exponent: Uint8Array;
}

/** Interpreta RSAPublicKey (PKCS#1): SEQUENCE { modulus INTEGER, publicExponent INTEGER }. */
export function parsePkcs1PublicKey(der: Uint8Array): RsaPublicKey {
  const root = readNode(der);
  if (root.tag !== Tag.SEQUENCE) throw new Error('RSAPublicKey inválida');
  const [n, e] = readChildren(root.value);
  if (n?.tag !== Tag.INTEGER || e?.tag !== Tag.INTEGER) throw new Error('RSAPublicKey inválida');
  return { modulus: integerMagnitude(n.value), exponent: integerMagnitude(e.value) };
}

export function encodePkcs1PublicKey(key: RsaPublicKey): Uint8Array {
  return seq(unsignedInteger(key.modulus), unsignedInteger(key.exponent));
}

/** Extrai a chave pública RSA de um certificado X.509 (DER). */
export function rsaPublicKeyFromCertificate(certDer: Uint8Array): RsaPublicKey {
  const cert = readNode(certDer);
  const [tbs] = readChildren(cert.value);
  if (!tbs || tbs.tag !== Tag.SEQUENCE) throw new Error('Certificado inválido');
  const fields = readChildren(tbs.value);
  // version [0] é opcional; SubjectPublicKeyInfo é o 6º campo após serial.
  const offset = fields[0]?.tag === Tag.CONTEXT_0 ? 1 : 0;
  const spki = fields[offset + 5];
  if (!spki || spki.tag !== Tag.SEQUENCE) throw new Error('Certificado sem SubjectPublicKeyInfo');
  const [algorithm, publicKey] = readChildren(spki.value);
  const algOid = algorithm ? readChildren(algorithm.value)[0] : undefined;
  if (!algOid || !bytesEqualLoose(algOid.raw, oid(OID_RSA_ENCRYPTION))) {
    throw new Error('A chave do certificado não é RSA');
  }
  if (!publicKey || publicKey.tag !== Tag.BIT_STRING) throw new Error('Chave pública inválida');
  return parsePkcs1PublicKey(publicKey.value.slice(1)); // 1º byte = bits não usados
}

function bytesEqualLoose(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export interface SelfSignedCertificateOptions {
  commonName: string;
  publicKey: RsaPublicKey;
  serialNumber: Uint8Array;
  notBefore: Date;
  notAfter: Date;
  /** Assina com SHA-256/RSA PKCS#1 v1.5 usando a chave privada correspondente. */
  sign: (tbs: Uint8Array) => Promise<Uint8Array>;
}

export async function createSelfSignedCertificate(
  opts: SelfSignedCertificateOptions,
): Promise<Uint8Array> {
  const sigAlg = seq(oid(OID_SHA256_WITH_RSA), derNull());
  const name = seq(set(seq(oid(OID_COMMON_NAME), utf8String(opts.commonName))));
  const spki = seq(
    seq(oid(OID_RSA_ENCRYPTION), derNull()),
    bitString(encodePkcs1PublicKey(opts.publicKey)),
  );
  const tbs = seq(
    tlv(Tag.CONTEXT_0, smallInteger(2)), // v3
    unsignedInteger(opts.serialNumber),
    sigAlg,
    name, // issuer = subject (autoassinado)
    seq(time(opts.notBefore), time(opts.notAfter)),
    name,
    spki,
  );
  const signature = await opts.sign(tbs);
  return seq(tbs, sigAlg, bitString(signature));
}

export function certificateToPem(der: Uint8Array, toBase64: (b: Uint8Array) => string): string {
  const b64 = toBase64(der)
    .replace(/(.{64})/g, '$1\n')
    .trimEnd();
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;
}
