/**
 * What the side service refuses (400) in the name of a calendar resource and in the name and
 * display name of a team calendar: a blank one, or one holding a control character (line break,
 * tab, NUL...), which the DAV server cannot take in its XML.
 */
export type CalendarNameProblem = "blank" | "controlCharacters";

// Unicode category Cc, the characters Java's Character.isISOControl matches
const CONTROL_CHARACTER = /\p{Cc}/u;

export const hasControlCharacter = (value: string): boolean => CONTROL_CHARACTER.test(value);

/** Why a required name is refused, or null when it is accepted. */
export const calendarNameProblem = (name: string): CalendarNameProblem | null => {
  if (hasControlCharacter(name)) return "controlCharacters";
  return name.trim() ? null : "blank";
};

/** Why an optional name, left empty or blank to fall back on another, is refused. */
export const optionalCalendarNameProblem = (name: string): CalendarNameProblem | null =>
  hasControlCharacter(name) ? "controlCharacters" : null;

/**
 * The problem to show under a field while it is typed: none for an empty field, which only
 * disables the submission as any required field does.
 */
export const shownCalendarNameProblem = (name: string, problem: CalendarNameProblem | null): CalendarNameProblem | null =>
  name === "" ? null : problem;
