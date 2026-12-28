/**
 * The limits the calendar side service puts on its ICS and vCard imports: each
 * refusal answers before any task is created, and tells the operator what to do.
 */
import axios from "axios";

export type ImportRefusal = "tooLarge" | "tooManyItems" | "timeout" | "tooManyPending";

// "Invalid request body: 12 events to import, beyond the maximum of 10": the other 400
// (invalid or empty document) keep their generic handling.
const TOO_MANY_ITEMS_MESSAGE = /beyond the maximum of/i;

const serverMessage = (data: unknown): string =>
  typeof data === "object" && data !== null && "message" in data && typeof data.message === "string"
    ? data.message
    : typeof data === "string" ? data : "";

const REFUSALS_BY_STATUS: Record<number, (data: unknown) => ImportRefusal | undefined> = {
  400: (data) => (TOO_MANY_ITEMS_MESSAGE.test(serverMessage(data)) ? "tooManyItems" : undefined),
  408: () => "timeout",
  413: () => "tooLarge",
  429: () => "tooManyPending",
};

export const importRefusalOf = (err: unknown): ImportRefusal | undefined => {
  if (!axios.isAxiosError(err) || !err.response) return undefined;
  return REFUSALS_BY_STATUS[err.response.status]?.(err.response.data);
};
