import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import { MAIL_DELETION_STEPS, MAIL_USERNAME_CHANGE_STEPS } from "./mail-task-steps";

type Tree = { [key: string]: string | Tree };

const translationOf = (key: string): unknown =>
  key.split(".").reduce<unknown>((node, part) => (node as Tree | undefined)?.[part], en as Tree);

describe("mail task steps", () => {
  it.each([...MAIL_DELETION_STEPS, ...MAIL_USERNAME_CHANGE_STEPS])("describes $name in the UI language", ({ descriptionKey }) => {
    expect(typeof translationOf(descriptionKey)).toBe("string");
  });

  it.each([
    ["deletion", MAIL_DELETION_STEPS],
    ["username change", MAIL_USERNAME_CHANGE_STEPS],
  ])("names each %s step once", (_, steps) => {
    const names = steps.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("knows the Sieve deletion and username change steps", () => {
    expect(MAIL_DELETION_STEPS.map(({ name }) => name)).toContain("SieveUserDeletionTaskStep");
    expect(MAIL_USERNAME_CHANGE_STEPS.map(({ name }) => name)).toContain("SieveUsernameChangeTaskStep");
  });
});
