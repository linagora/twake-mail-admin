import { TaskParam } from "./types";

// WebAdmin reads its rates as Java ints, and refuses 0 or less (or creates tasks that fail)
const MAX_INT = 2147483647;

// The units James' DurationParser understands; a bare number counts in days
const DURATION_PATTERN =
  /^\s*(\d+)\s*(ms|msec|msecs|s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hour|hours|d|day|days|w|week|weeks|month|months|y|year|years)?\s*$/i;

export type ParamValidation = "positiveInteger" | "duration";

// How a parameter is checked: given by the parameter, else every rate (`...PerSecond`) is a
// whole number greater than 0 and an "older than" is a duration
export const paramValidation = (param: TaskParam): ParamValidation | undefined => {
  if (param.validation) return param.validation;
  if (param.type !== "input") return undefined;
  if (/PerSecond$/.test(param.key)) return "positiveInteger";
  if (param.key === "olderThan") return "duration";
  return undefined;
};

const isPositiveInteger = (value: string) => /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= MAX_INT;

const isDuration = (value: string) => {
  const match = DURATION_PATTERN.exec(value);
  return match !== null && isPositiveInteger(match[1]);
};

const CHECKS: Record<ParamValidation, { isValid: (value: string) => boolean; errorKey: string }> = {
  positiveInteger: { isValid: isPositiveInteger, errorKey: "commonTasks.params.invalidPositiveInteger" },
  duration: { isValid: isDuration, errorKey: "commonTasks.params.invalidDuration" },
};

/**
 * The translation key of what is wrong with the typed value, or null when it can be sent.
 * An empty optional field is left out of the request: the server applies its default.
 */
export const paramErrorKey = (param: TaskParam, value: string | boolean | undefined): string | null => {
  const validation = paramValidation(param);
  if (!validation || typeof value === "boolean") return null;
  const typed = (value ?? "").trim();
  if (!typed) return param.optional === false ? "commonTasks.params.required" : null;
  const check = CHECKS[validation];
  return check.isValid(typed) ? null : check.errorKey;
};
