import { describe, expect, it } from "vitest";
import { calendarNameProblem, optionalCalendarNameProblem, shownCalendarNameProblem } from "./calendar-name";

describe("calendarNameProblem", () => {
  it.each(["a\nb", "a\rb", "a\tb", "a\u0000b", "a\u0007b", "a\u007fb", "a\u0085b", "\tRoom"])(
    "refuses the control character of %j",
    (name) => expect(calendarNameProblem(name)).toBe("controlCharacters"),
  );

  it.each(["", " ", "   "])("refuses the blank name %j", (name) => {
    expect(calendarNameProblem(name)).toBe("blank");
  });

  it.each(["Room", "Salle de réunion", "Équipe 🚀", "会议室", "  padded  "])("accepts %j", (name) => {
    expect(calendarNameProblem(name)).toBeNull();
  });

  it("accepts a character the DAV server refuses but which is no control character, leaving it to the server", () => {
    expect(calendarNameProblem("a￾b")).toBeNull();
  });
});

describe("optionalCalendarNameProblem", () => {
  it.each(["", "   "])("accepts the blank name %j, which falls back on another", (name) => {
    expect(optionalCalendarNameProblem(name)).toBeNull();
  });

  it("refuses a control character", () => {
    expect(optionalCalendarNameProblem("Sales\u0007")).toBe("controlCharacters");
  });
});

describe("shownCalendarNameProblem", () => {
  it("shows nothing for an empty field", () => {
    expect(shownCalendarNameProblem("", "blank")).toBeNull();
  });

  it("shows that a typed name is blank", () => {
    expect(shownCalendarNameProblem("  ", "blank")).toBe("blank");
  });
});
