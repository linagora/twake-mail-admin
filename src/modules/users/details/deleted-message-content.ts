import { isMissingRoute } from "@/lib/missing-route";
import { DeletedMessage } from "../types";

export interface MimeSummary {
  from?: string;
  to?: string;
  subject?: string;
  date?: string;
}

const SUMMARY_HEADERS: Record<string, keyof MimeSummary> = {
  from: "from",
  to: "to",
  subject: "subject",
  date: "date",
};

const headerSection = (raw: string): string => raw.split(/\r?\n\r?\n/, 1)[0];

// A header continued on the next line starts it with a space or a tab (RFC 5322 folding)
const unfoldedHeaderLines = (raw: string): string[] =>
  headerSection(raw).replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/);

const toHeader = (line: string): [string, string] | null => {
  const colon = line.indexOf(":");
  return colon > 0 ? [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()] : null;
};

/**
 * From, To, Subject and Date of a raw MIME message, as written in its headers (not decoded).
 * The first occurrence of each wins.
 */
export const summarizeMime = (raw: string): MimeSummary =>
  unfoldedHeaderLines(raw)
    .map(toHeader)
    .filter((header): header is [string, string] => header !== null && header[0] in SUMMARY_HEADERS)
    .reduce<MimeSummary>((summary, [name, value]) => {
      const key = SUMMARY_HEADERS[name];
      return summary[key] === undefined ? { ...summary, [key]: value } : summary;
    }, {});

/** What names a deleted message to the operator: its subject, else its sender, else its id. */
export const deletedMessageLabel = (msg: DeletedMessage): string => msg.subject || msg.sender || msg.messageId;

// Keeps the id readable as a file name on every OS
const safeFileName = (messageId: string): string => messageId.replace(/[^A-Za-z0-9._-]/g, "_");

/** Saves the content of a deleted message as `<messageId>.eml`, then releases its object URL. */
export const saveAsEml = (content: Blob, messageId: string): void => {
  const url = window.URL.createObjectURL(new Blob([content], { type: "message/rfc822" }));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${safeFileName(messageId)}.eml`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

interface HttpError {
  response?: { status?: number };
}

const statusOf = (err: unknown): number | undefined => (err as HttpError | null)?.response?.status;

/** A server older than JAMES-4185 has no route to read a deleted message: 404 of a missing route, or 405. */
export const isReadUnsupported = (err: unknown): boolean => isMissingRoute(err) || statusOf(err) === 405;

/** The vault no longer holds the message (e.g. purged once expired) or the user is gone. */
export const isMessageGone = (err: unknown): boolean => statusOf(err) === 404 && !isMissingRoute(err);
