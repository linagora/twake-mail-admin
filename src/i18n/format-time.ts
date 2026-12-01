import { currentLocale } from "./locale";

/**
 * The time of day of a date in the UI language, as every "at <time>" line of
 * the console shows it: "3:38:20 AM" in English, "03:38:20" in French.
 */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString(currentLocale());
}
