import { describe, expect, it } from "vitest";
import { paramErrorKey } from "./param-validation";
import { TaskParam } from "./types";

const rate: TaskParam = { key: "messagesPerSecond", defaultValue: "50", type: "input" };
const olderThan: TaskParam = { key: "olderThan", defaultValue: "5d", type: "input" };

describe("task parameter validation", () => {
  it.each(["0", "-1", "1.5", "abc", "99999999999", "1e3"])("refuses the rate %s", (value) => {
    expect(paramErrorKey(rate, value)).toBe("commonTasks.params.invalidPositiveInteger");
  });

  it.each(["1", "50", " 100 ", "2147483647"])("accepts the rate %s", (value) => {
    expect(paramErrorKey(rate, value)).toBeNull();
  });

  it("leaves an empty optional rate to the server default", () => {
    expect(paramErrorKey(rate, "")).toBeNull();
    expect(paramErrorKey({ ...rate, optional: false }, "")).toBe("commonTasks.params.required");
  });

  it("checks every rate, whatever its name", () => {
    expect(paramErrorKey({ key: "usersPerSecond", type: "input" }, "0")).not.toBeNull();
    expect(paramErrorKey({ key: "eventsPerSecond", type: "input" }, "-5")).not.toBeNull();
  });

  it("leaves other free-text parameters alone", () => {
    expect(paramErrorKey({ key: "ldapFilter", type: "input" }, "(uid=*)")).toBeNull();
    expect(paramErrorKey({ key: "associatedProbability", type: "input" }, "0.01")).toBeNull();
  });

  it.each(["abc", "0d", "-5d", "5x", "d"])("refuses the duration %s", (value) => {
    expect(paramErrorKey(olderThan, value)).toBe("commonTasks.params.invalidDuration");
  });

  it.each(["5d", "12h", "2w", "1y", "3 days", "7"])("accepts the duration %s", (value) => {
    expect(paramErrorKey(olderThan, value)).toBeNull();
  });
});
