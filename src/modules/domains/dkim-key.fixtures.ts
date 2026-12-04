// PEM keys whose modulus has a chosen size, without generating a real (slow) large key:
// only the structure the console reads is real.

const derLength = (length: number): number[] => {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  return [0x80 | bytes.length, ...bytes];
};

const der = (tag: number, content: number[]): number[] => [tag, ...derLength(content.length), ...content];

const integer = (content: number[]) => der(0x02, content);

// A positive modulus of exactly `bits` bits: its top bit set, a leading zero when it falls on a byte boundary
const modulus = (bits: number): number[] => {
  const bytes = Math.ceil(bits / 8);
  const top = 1 << ((bits - 1) % 8);
  const value = [top, ...new Array<number>(bytes - 1).fill(0xff)];
  return top & 0x80 ? [0, ...value] : value;
};

const pkcs1 = (bits: number) => der(0x30, [...integer([0]), ...integer(modulus(bits)), ...integer([1, 0, 1])]);

const RSA_ALGORITHM = der(0x30, [...der(0x06, [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]), 0x05, 0x00]);

const pkcs8 = (bits: number) => der(0x30, [...integer([0]), ...RSA_ALGORITHM, ...der(0x04, pkcs1(bits))]);

const pem = (label: string, bytes: number[]) =>
  `-----BEGIN ${label}-----\n${btoa(String.fromCharCode(...bytes)).replace(/(.{64})/g, "$1\n")}\n-----END ${label}-----\n`;

export const fakeRsaPem = (bits: number, format: "pkcs1" | "pkcs8" = "pkcs8"): string =>
  format === "pkcs1" ? pem("RSA PRIVATE KEY", pkcs1(bits)) : pem("PRIVATE KEY", pkcs8(bits));
