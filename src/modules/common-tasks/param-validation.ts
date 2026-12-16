import { TaskParam } from "./types";

// WebAdmin reads its rates as Java ints, and refuses 0 or less (or creates tasks that fail)
const MAX_INT = 2147483647;

// The units James' DurationParser understands; a bare number counts in days
const DURATION_PATTERN =
  /^\s*(\d+)\s*(ms|msec|msecs|s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hour|hours|d|day|days|w|week|weeks|month|months|y|year|years)?\s*$/i;

// How long each unit lasts, as Java's ChronoUnit estimates it (a month is 1/12 of a year)
const SECOND_MS = 1000;
const DAY_MS = 86_400 * SECOND_MS;
const YEAR_MS = 365.2425 * DAY_MS;
const UNIT_MS: [RegExp, number][] = [
  [/^(ms|msecs?)$/, 1],
  [/^(s|secs?|seconds?)$/, SECOND_MS],
  [/^(m|mins?|minutes?)$/, 60 * SECOND_MS],
  [/^(h|hours?)$/, 3600 * SECOND_MS],
  [/^(d|days?)$/, DAY_MS],
  [/^(w|weeks?)$/, 7 * DAY_MS],
  [/^months?$/, YEAR_MS / 12],
  [/^(y|years?)$/, YEAR_MS],
];

// The longest retention the unsent mails purge accepts
export const MAX_RETENTION_DAYS = 36500;

export type ParamValidation = "positiveInteger" | "nonNegativeInteger" | "duration" | "retention";

// How a parameter is checked: given by the parameter, else every rate (`...PerSecond`) is a
// whole number greater than 0 and an "older than" is a duration
export const paramValidation = (param: TaskParam): ParamValidation | undefined => {
  if (param.validation) return param.validation;
  if (param.type !== "input") return undefined;
  if (/PerSecond$/.test(param.key)) return "positiveInteger";
  if (param.key === "olderThan") return "duration";
  return undefined;
};

const isNonNegativeInteger = (value: string) => /^\d+$/.test(value) && Number(value) <= MAX_INT;

const isPositiveInteger = (value: string) => isNonNegativeInteger(value) && Number(value) > 0;

const isDuration = (value: string) => {
  const match = DURATION_PATTERN.exec(value);
  return match !== null && isPositiveInteger(match[1]);
};

const durationMillis = (value: string): number | null => {
  const match = DURATION_PATTERN.exec(value);
  if (!match) return null;
  const unit = (match[2] ?? "d").toLowerCase();
  const unitMs = UNIT_MS.find(([pattern]) => pattern.test(unit))?.[1];
  return unitMs === undefined ? null : Number(match[1]) * unitMs;
};

// A duration greater than 0 and of at most MAX_RETENTION_DAYS
const isRetention = (value: string) => {
  const millis = durationMillis(value);
  return millis !== null && millis > 0 && millis <= MAX_RETENTION_DAYS * DAY_MS;
};

const CHECKS: Record<ParamValidation, { isValid: (value: string) => boolean; errorKey: string }> = {
  positiveInteger: { isValid: isPositiveInteger, errorKey: "commonTasks.params.invalidPositiveInteger" },
  nonNegativeInteger: { isValid: isNonNegativeInteger, errorKey: "commonTasks.params.invalidNonNegativeInteger" },
  duration: { isValid: isDuration, errorKey: "commonTasks.params.invalidDuration" },
  retention: { isValid: isRetention, errorKey: "commonTasks.params.invalidRetention" },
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
