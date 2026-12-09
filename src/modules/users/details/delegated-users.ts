/** How a delegated user may send: as the base user, or only on behalf of them (`Sender` header). */
export type SendMode = "sendAs" | "onBehalf";

export interface DelegatedUser {
  username: string;
  // Unknown when the server predates the restriction to sending on behalf
  sendMode?: SendMode;
}

/** One entry of `GET /users/{user}/authorizedUsers?details=true`, or a bare address from an older server. */
export type DelegatedUserEntry = string | { username: string; sendAs?: boolean };

const toSendMode = (sendAs: boolean | undefined): SendMode | undefined => {
  if (sendAs === undefined) return undefined;
  return sendAs ? "sendAs" : "onBehalf";
};

export const toDelegatedUser = (entry: DelegatedUserEntry): DelegatedUser =>
  typeof entry === "string"
    ? { username: entry }
    : { username: entry.username, sendMode: toSendMode(entry.sendAs) };

export const toDelegatedUsers = (entries: DelegatedUserEntry[]): DelegatedUser[] => entries.map(toDelegatedUser);

/**
 * Whether the server lets a delegated user be restricted to sending on behalf. An older server
 * ignores `details` and lists bare addresses; an empty list tells nothing, so it is assumed able,
 * and the list re-read after the add tells whether the restriction was applied (see `ignoredOnBehalf`).
 */
export const supportsSendMode = (delegated: DelegatedUser[]): boolean =>
  delegated.every((user) => user.sendMode !== undefined);

export const sameAddress = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const findDelegatedUser = (delegated: DelegatedUser[], address: string): DelegatedUser | undefined =>
  address.trim() ? delegated.find((user) => sameAddress(user.username, address)) : undefined;

/**
 * Whether the list re-read after restricting a delegated user to sending on behalf shows the server
 * ignored it: the entry is listed, but as a bare address (older server) or as sending as the user.
 */
export const ignoredOnBehalf = (delegated: DelegatedUser[], address: string): boolean => {
  const user = findDelegatedUser(delegated, address);
  return !!user && user.sendMode !== "onBehalf";
};

const domainOf = (address: string): string => address.trim().toLowerCase().split("@")[1] ?? "";

/** Whether the delegated user belongs to another domain: the server refuses it unless cross-domain access is allowed. */
export const isOtherDomain = (username: string, delegatedUser: string): boolean => {
  const delegatedDomain = domainOf(delegatedUser);
  return !!delegatedDomain && !!domainOf(username) && delegatedDomain !== domainOf(username);
};
