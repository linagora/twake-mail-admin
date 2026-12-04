/**
 * What the console checks of a DKIM configuration before sending it. tmail-backend stays the
 * final check: a key the console cannot read is sent as typed.
 */

export const MIN_DKIM_KEY_BITS = 1024;
export const MAX_DKIM_KEY_BITS = 4096;

// The DNS labels a selector is made of, separated by dots
const SELECTOR_PATTERN = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/;
const MAX_DNS_NAME_LENGTH = 253;

export type SelectorProblem = "invalid" | "tooLong";

export const dkimRecordName = (selector: string, domain: string) => `${selector}._domainkey.${domain}`;

export const selectorProblem = (selector: string, domain: string): SelectorProblem | null => {
  if (!SELECTOR_PATTERN.test(selector)) return "invalid";
  if (dkimRecordName(selector, domain).length > MAX_DNS_NAME_LENGTH) return "tooLong";
  return null;
};

// The selector after the current one: its trailing number plus one, or "2" appended
export const nextSelector = (selector: string): string => {
  const match = /^(.*?)(\d+)$/.exec(selector);
  return match ? `${match[1]}${Number(match[2]) + 1}` : `${selector}2`;
};

export type KeySizeProblem = "tooSmall" | "tooLarge";

export const keySizeProblem = (bits: number | null): KeySizeProblem | null => {
  if (bits === null) return null;
  if (bits < MIN_DKIM_KEY_BITS) return "tooSmall";
  if (bits > MAX_DKIM_KEY_BITS) return "tooLarge";
  return null;
};

// ---------------------------------------------------------------------------
// RSA key size, read from the PEM
// ---------------------------------------------------------------------------

const PEM_PATTERN = /-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----([\s\S]*?)-----END \1-----/;

const TAG_INTEGER = 0x02;
const TAG_OCTET_STRING = 0x04;
const TAG_OID = 0x06;
const TAG_SEQUENCE = 0x30;
// 1.2.840.113549.1.1.1 (rsaEncryption), DER encoded
const RSA_ENCRYPTION_OID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];

interface DerElement {
  tag: number;
  content: Uint8Array;
}

class DerReader {
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {}

  read(): DerElement {
    const tag = this.byte();
    const length = this.length();
    if (this.offset + length > this.bytes.length) throw new Error("truncated DER");
    const content = this.bytes.subarray(this.offset, this.offset + length);
    this.offset += length;
    return { tag, content };
  }

  expect(tag: number): Uint8Array {
    const element = this.read();
    if (element.tag !== tag) throw new Error(`unexpected DER tag ${element.tag}`);
    return element.content;
  }

  private byte(): number {
    if (this.offset >= this.bytes.length) throw new Error("truncated DER");
    return this.bytes[this.offset++];
  }

  private length(): number {
    const first = this.byte();
    if (first < 0x80) return first;
    const octets = first & 0x7f;
    if (octets === 0 || octets > 4) throw new Error("unsupported DER length");
    return Array.from({ length: octets }).reduce<number>((acc) => acc * 256 + this.byte(), 0);
  }
}

const integerBits = (content: Uint8Array): number => {
  const firstNonZero = content.findIndex((b) => b !== 0);
  if (firstNonZero < 0) return 0;
  return (content.length - firstNonZero - 1) * 8 + content[firstNonZero].toString(2).length;
};

// RSAPrivateKey ::= SEQUENCE { version INTEGER, modulus INTEGER, ... }
const pkcs1ModulusBits = (der: Uint8Array): number => {
  const key = new DerReader(new DerReader(der).expect(TAG_SEQUENCE));
  key.expect(TAG_INTEGER);
  return integerBits(key.expect(TAG_INTEGER));
};

const sameBytes = (a: Uint8Array, b: number[]) => a.length === b.length && b.every((byte, i) => a[i] === byte);

// PrivateKeyInfo ::= SEQUENCE { version INTEGER, algorithm SEQUENCE { OID, params }, privateKey OCTET STRING }
const pkcs8ModulusBits = (der: Uint8Array): number | null => {
  const info = new DerReader(new DerReader(der).expect(TAG_SEQUENCE));
  info.expect(TAG_INTEGER);
  const algorithm = new DerReader(info.expect(TAG_SEQUENCE)).expect(TAG_OID);
  if (!sameBytes(algorithm, RSA_ENCRYPTION_OID)) return null;
  return pkcs1ModulusBits(info.expect(TAG_OCTET_STRING));
};

const base64Bytes = (base64: string): Uint8Array =>
  Uint8Array.from(atob(base64.replace(/\s+/g, "")), (c) => c.charCodeAt(0));

/** The modulus size of an unencrypted PKCS#1 or PKCS#8 RSA private key, or null when it cannot be read. */
export const rsaKeyBits = (pem: string): number | null => {
  const match = PEM_PATTERN.exec(pem);
  if (!match) return null;
  try {
    const der = base64Bytes(match[2]);
    return match[1] === "RSA PRIVATE KEY" ? pkcs1ModulusBits(der) : pkcs8ModulusBits(der);
  } catch {
    return null;
  }
};
