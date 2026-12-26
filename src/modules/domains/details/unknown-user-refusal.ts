import { useState } from "react";
import axios from "axios";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

// tmail-backend bed0373 (extra sender, folder extra ACL entry) and 6e93c48 (member): adding a user
// with no account to a team mailbox answers 404 "User <user> does not exist", as it does for a
// missing team mailbox or folder: only the server message tells them apart.
const UNKNOWN_USER_MESSAGE = /^User\b.*\bdoes not exist/i;

const serverMessage = (err: unknown): string => {
  const data: unknown = axios.isAxiosError(err) ? err.response?.data : undefined;
  return typeof data === "object" && data !== null && "message" in data && typeof data.message === "string"
    ? data.message
    : "";
};

/**
 * A 404 naming the user, or with no message at all for a user the console already found
 * missing: the team mailbox and its folder are there, the user is not.
 */
export const isUnknownUserRefusal = (err: unknown, userKnownMissing: boolean): boolean => {
  if (!axios.isAxiosError(err) || err.response?.status !== 404) return false;
  const message = serverMessage(err);
  return message ? UNKNOWN_USER_MESSAGE.test(message) : userKnownMissing;
};

/**
 * The address the server refused as no existing user, while it is still the typed one.
 * `refuse` keeps the modal open on such a refusal, and rethrows any other error.
 */
export function useUnknownUserRefusal(typedUser: string, userStatus: UserExistsStatus) {
  const [refusedUser, setRefusedUser] = useState<string | null>(null);
  const refused = refusedUser !== null && refusedUser === typedUser.trim();

  const refuse = (err: unknown, username: string): false => {
    if (!isUnknownUserRefusal(err, userStatus === "not_found")) throw err;
    setRefusedUser(username);
    return false;
  };

  return { refused, refuse };
}
