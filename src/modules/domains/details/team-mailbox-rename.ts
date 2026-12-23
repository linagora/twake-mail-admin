import axios from "axios";
import { teamMailboxNameProblem, TeamMailboxNameProblem } from "./team-mailbox-name";

/** Why the typed new name cannot be sent, or null when it can. */
export type RenameProblem = TeamMailboxNameProblem | "unchanged";

export const renameProblem = (currentName: string, newName: string): RenameProblem | null =>
  newName === currentName ? "unchanged" : teamMailboxNameProblem(newName);

/** What a refused rename means, from the WebAdmin status code. */
export type RenameFailure = "invalid" | "missing" | "conflict" | "partial";

const FAILURES_BY_STATUS: Readonly<Record<number, RenameFailure>> = {
  400: "invalid",
  404: "missing",
  409: "conflict",
  // The rename may have been partially applied
  500: "partial",
};

export const renameFailure = (err: unknown): RenameFailure | null =>
  axios.isAxiosError(err) ? FAILURES_BY_STATUS[err.response?.status ?? 0] ?? null : null;
