import { isDotSegment } from "@/lib/mailbox-path";

/**
 * tmail-backend refuses longer names with a 400: the default folders of a team mailbox,
 * e.g. `<name>.Templates`, must fit into the 200 characters limit of mailbox names.
 */
export const TEAM_MAILBOX_NAME_MAX_LENGTH = 190;

const ALLOWED_CHARACTERS = /^[#a-zA-Z0-9_-]*$/;

/** Why tmail-backend would refuse a team mailbox name, or null when it accepts it. */
export type TeamMailboxNameProblem = "dotName" | "invalidCharacters" | "leadingHash" | "tooLong";

const PROBLEM_CHECKS: ReadonlyArray<[TeamMailboxNameProblem, (name: string) => boolean]> = [
  // "." and ".." would be resolved away from the request URL, which would then reach the domain route
  ["dotName", isDotSegment],
  ["invalidCharacters", (name) => !ALLOWED_CHARACTERS.test(name)],
  ["leadingHash", (name) => name.startsWith("#")],
  ["tooLong", (name) => name.length > TEAM_MAILBOX_NAME_MAX_LENGTH],
];

export const teamMailboxNameProblem = (name: string): TeamMailboxNameProblem | null =>
  PROBLEM_CHECKS.find(([, isRefused]) => isRefused(name))?.[0] ?? null;
