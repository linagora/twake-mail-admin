import { describe, expect, it } from "vitest";
import { nextSelector, selectorProblem, storeDkimCommand, toDkimRequest, zoneFileLine } from "./dkim-commands";

describe("DKIM selector", () => {
  it.each(["s1", "dkim-2026", "mail.s1", "S1"])("accepts the DNS labels %s", (selector) => {
    expect(selectorProblem({ selector, domain: "example.com" })).toBeNull();
  });

  it.each(["", "s 1", "s_1", ".s1", "s1.", "s1..a", "sél"])("refuses %j", (selector) => {
    expect(selectorProblem({ selector, domain: "example.com" })).toBe("invalid");
  });

  it("refuses a selector whose record name exceeds 253 characters", () => {
    const domain = "example.com";
    // "._domainkey.example.com" is 23 characters
    expect(selectorProblem({ selector: "a".repeat(230), domain })).toBeNull();
    expect(selectorProblem({ selector: "a".repeat(231), domain })).toBe("tooLong");
  });

  it.each([
    ["s1", "s2"],
    ["s9", "s10"],
    ["dkim2025", "dkim2026"],
    ["sel009", "sel010"],
    ["mail", "mail2"],
  ])("suggests rotating %s to %s", (current, next) => {
    expect(nextSelector(current)).toBe(next);
  });
});

describe("DKIM request", () => {
  it("leaves the private key out for the server to generate one", () => {
    expect(toDkimRequest({ selector: " s1 ", keySource: "generate", privateKey: "ignored" })).toEqual({ selector: "s1" });
  });

  it("sends the private key provided", () => {
    expect(toDkimRequest({ selector: "s1", keySource: "provide", privateKey: "PEM" })).toEqual({ selector: "s1", privateKey: "PEM" });
  });

  it("masks the private key in the command preview", () => {
    const command = storeDkimCommand("example.com", { selector: "s1", privateKey: "-----BEGIN PRIVATE KEY-----secret" });
    expect(command).toBe(`curl -XPUT /domains/example.com/dkim -H "Content-Type: application/json" -d '{"selector":"s1","privateKey":"***"}'`);
    expect(command).not.toContain("secret");
  });

  it("previews a generated key without private key", () => {
    expect(storeDkimCommand("example.com", { selector: "s1" })).toBe(
      `curl -XPUT /domains/example.com/dkim -H "Content-Type: application/json" -d '{"selector":"s1"}'`
    );
  });
});

describe("DKIM zone file line", () => {
  it("splits a value longer than a TXT string into quoted strings of 255 characters", () => {
    const value = `v=DKIM1; k=rsa; p=${"A".repeat(400)}`;
    const line = zoneFileLine({ name: "s1._domainkey.example.com", type: "TXT", value }, "example.com");
    const strings = [...line.matchAll(/"([^"]*)"/g)].map((match) => match[1]);

    expect(line.startsWith("s1._domainkey IN TXT ( \"v=DKIM1;")).toBe(true);
    expect(strings.map((s) => s.length)).toEqual([255, value.length - 255]);
    expect(strings.join("")).toBe(value);
  });
});
