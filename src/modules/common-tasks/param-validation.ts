import { TaskParam } from "./types";

// WebAdmin reads its rates as Java ints, and refuses 0 or less (or creates tasks that fail)
const MAX_INT = 2147483647;

// The units James' DurationParser understands; a bare number counts in days
const DURATION_PATTERN =
  /^\s*(\d+)\s*(ms|msec|msecs|s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hour|hours|d|day|days|w|week|weeks|month|months|y|year|years)?\s*$/i;

const SECOND_MS = 1000;
const DAY_MS = 86_400 * SECOND_MS;
// The length of each unit as Java's ChronoUnit, on which DurationParser relies, counts it
const YEAR_MS = 31_556_952 * SECOND_MS;
const UNIT_MS: Record<string, number> = {
  ms: 1, msec: 1, msecs: 1,
  s: SECOND_MS, sec: SECOND_MS, secs: SECOND_MS, second: SECOND_MS, seconds: SECOND_MS,
  m: 60 * SECOND_MS, min: 60 * SECOND_MS, mins: 60 * SECOND_MS, minute: 60 * SECOND_MS, minutes: 60 * SECOND_MS,
  h: 3_600 * SECOND_MS, hour: 3_600 * SECOND_MS, hours: 3_600 * SECOND_MS,
  d: DAY_MS, day: DAY_MS, days: DAY_MS,
  w: 7 * DAY_MS, week: 7 * DAY_MS, weeks: 7 * DAY_MS,
  month: YEAR_MS / 12, months: YEAR_MS / 12,
  y: YEAR_MS, year: YEAR_MS, years: YEAR_MS,
};

// The unsent mails purge keeps its cutoff within a date: a retention of at most 36500 days
export const MAX_RETENTION_DAYS = 36_500;

export type ParamValidation = "positiveInteger" | "duration" | "retention";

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

/** The length of a duration DurationParser reads, in milliseconds; null when it cannot read it. */
export const durationMillis = (value: string): number | null => {
  const match = DURATION_PATTERN.exec(value);
  return match ? Number(match[1]) * UNIT_MS[(match[2] ?? "d").toLowerCase()] : null;
};

const isRetention = (value: string) => {
  const millis = durationMillis(value);
  return millis !== null && millis > 0 && millis <= MAX_RETENTION_DAYS * DAY_MS;
};

const CHECKS: Record<ParamValidation, { isValid: (value: string) => boolean; errorKey: string }> = {
  positiveInteger: { isValid: isPositiveInteger, errorKey: "commonTasks.params.invalidPositiveInteger" },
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
