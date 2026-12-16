import { describe, expect, it } from "vitest";
import { TEAM_MAILBOX_NAME_MAX_LENGTH, teamMailboxNameProblem } from "./team-mailbox-name";

describe("teamMailboxNameProblem", () => {
  it.each(["sales", "Sales_Team-2", "a#b", "a".repeat(TEAM_MAILBOX_NAME_MAX_LENGTH)])("accepts %s", (name) => {
    expect(teamMailboxNameProblem(name)).toBeNull();
  });

  it.each([
    [".", "dotName"],
    ["..", "dotName"],
    ["sales.team", "invalidCharacters"],
    ["sales@team", "invalidCharacters"],
    ["équipe", "invalidCharacters"],
    ["#sales", "leadingHash"],
    ["a".repeat(TEAM_MAILBOX_NAME_MAX_LENGTH + 1), "tooLong"],
  ])("refuses %s as %s", (name, problem) => {
    expect(teamMailboxNameProblem(name)).toBe(problem);
  });
});
