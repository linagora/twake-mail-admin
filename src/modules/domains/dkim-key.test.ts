import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { keySizeProblem, rsaKeyBits } from "./dkim-key";
import { fakeRsaPem } from "./dkim-key.fixtures";

const realKey = (format: "pkcs1" | "pkcs8") =>
  generateKeyPairSync("rsa", { modulusLength: 1024 })
    .privateKey.export({ type: format, format: "pem" })
    .toString();

describe("rsaKeyBits", () => {
  it("reads the size of a PKCS#8 key", () => {
    expect(rsaKeyBits(realKey("pkcs8"))).toBe(1024);
  });

  it("reads the size of a PKCS#1 key", () => {
    expect(rsaKeyBits(realKey("pkcs1"))).toBe(1024);
  });

  it.each([512, 2048, 4096, 4104, 16384])("reads a %i-bit modulus", (bits) => {
    expect(rsaKeyBits(fakeRsaPem(bits, "pkcs1"))).toBe(bits);
    expect(rsaKeyBits(fakeRsaPem(bits, "pkcs8"))).toBe(bits);
  });

  it("reads nothing from text that is no key", () => {
    expect(rsaKeyBits("hello")).toBeNull();
    expect(rsaKeyBits("-----BEGIN PRIVATE KEY-----\n!!!\n-----END PRIVATE KEY-----")).toBeNull();
    expect(rsaKeyBits("-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----")).toBeNull();
  });

  it("reads nothing from a PKCS#8 key of another algorithm", () => {
    const ecKey = generateKeyPairSync("ec", { namedCurve: "P-256" })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    expect(rsaKeyBits(ecKey)).toBeNull();
  });
});

describe("keySizeProblem", () => {
  it("accepts keys of 1024 to 4096 bits, and keys it could not read", () => {
    [1024, 2048, 4096, null].forEach((bits) => expect(keySizeProblem(bits)).toBeNull());
  });

  it("refuses smaller and larger keys", () => {
    expect(keySizeProblem(1023)).toBe("tooSmall");
    expect(keySizeProblem(4097)).toBe("tooLarge");
  });
});
