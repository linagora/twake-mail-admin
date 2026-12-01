import { afterAll, describe, expect, it } from "vitest";
import i18n from "./index";
import { formatTime } from "./format-time";

const SPACES = /\s/g;
const EARLY_MORNING = new Date(2026, 11, 1, 3, 38, 20);

function formatIn(language: string, date: Date): string {
  i18n.changeLanguage(language);
  return formatTime(date).replace(SPACES, " ");
}

afterAll(() => {
  i18n.changeLanguage("en");
});

describe("formatTime", () => {
  it("writes an English hour without a leading zero", () => {
    expect(formatIn("en", EARLY_MORNING)).toBe("3:38:20 AM");
  });

  it("writes a French hour on two digits", () => {
    expect(formatIn("fr", EARLY_MORNING)).toBe("03:38:20");
  });
});
