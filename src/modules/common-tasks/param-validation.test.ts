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

  const maxRetries: TaskParam = { key: "maxRetries", defaultValue: "", type: "input", validation: "nonNegativeInteger" };

  it.each(["-3", "1.5", "abc", "99999999999", "1e3"])("refuses the non-negative integer %s", (value) => {
    expect(paramErrorKey(maxRetries, value)).toBe("commonTasks.params.invalidNonNegativeInteger");
  });

  it.each(["0", "1", " 5 ", "2147483647", ""])("accepts the non-negative integer %j", (value) => {
    expect(paramErrorKey(maxRetries, value)).toBeNull();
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

  const retention: TaskParam = { key: "olderThan", defaultValue: "30d", type: "input", validation: "retention" };

  it.each(["abc", "0d", "0", "-5d", "5x", "36501d", "36501", "101y", "5215w"])("refuses the retention %s", (value) => {
    expect(paramErrorKey(retention, value)).toBe("commonTasks.params.invalidRetention");
  });

  it.each(["30d", "15", "12h", "90m", "45s", "36500d", "36500", "5214 weeks", "99y"])("accepts the retention %s", (value) => {
    expect(paramErrorKey(retention, value)).toBeNull();
  });

  it("leaves an empty retention to the server default", () => {
    expect(paramErrorKey(retention, "")).toBeNull();
  });
});
