import axios from "axios";
import { isMissingRoute } from "@/lib/missing-route";
import { teamMailboxNameProblem, TeamMailboxNameProblem } from "./team-mailbox-name";

/** Why the typed new name cannot be sent, or null when it can. */
export type RenameProblem = TeamMailboxNameProblem | "unchanged";

export const renameProblem = (currentName: string, newName: string): RenameProblem | null =>
  newName === currentName ? "unchanged" : teamMailboxNameProblem(newName);

/** What a refused rename means, from the WebAdmin status code. */
export type RenameFailure = "invalid" | "missing" | "conflict" | "partial" | "unsupported";

const FAILURES_BY_STATUS: Readonly<Record<number, RenameFailure>> = {
  400: "invalid",
  404: "missing",
  409: "conflict",
  // The rename may have been partially applied
  500: "partial",
};

const failureOfStatus = (err: unknown): RenameFailure | null =>
  axios.isAxiosError(err) ? FAILURES_BY_STATUS[err.response?.status ?? 0] ?? null : null;

// A backend predating the rename route answers 404 too, while the team mailbox exists
export const renameFailure = (err: unknown): RenameFailure | null =>
  isMissingRoute(err) ? "unsupported" : failureOfStatus(err);

/** The server state may no longer be the one shown: the team mailbox is gone, or half renamed. */
export const isStaleFailure = (failure: RenameFailure | null): boolean =>
  failure === "missing" || failure === "partial";
