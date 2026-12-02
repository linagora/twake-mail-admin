import { useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { isWellFormedUsername } from "@/hooks/use-check-user-exists";

/**
 * Whether the address of a user page is an account: "missing" (404) and "invalid" (400) are
 * told apart from "unknown" (refused, network or server error), where the page renders as
 * usual rather than hiding data on a transient failure. Like the other existence checks,
 * the HEAD request is not gated: a refusal only leaves the page as it was. A name no account can
 * have (spaces, several "@") is invalid without asking: WebAdmin answers 404 to some of them.
 * A name without domain that is not an account ("bob", "../../domains") is invalid too: with virtual
 * hosting no account nor mapping source can have it, and the address routes refuse it with a 400.
 * Without virtual hosting such a name is an account, which HEAD finds.
 */
export type AccountState = "checking" | "exists" | "missing" | "invalid" | "unknown";

export function useAccountState(username: string): AccountState {
  const [state, setState] = useState<AccountState>("checking");

  useEffect(() => {
    if (!isWellFormedUsername(username)) {
      setState("invalid");
      return;
    }
    let cancelled = false;
    setState("checking");
    apiClient.head(`/users/${encodeURIComponent(username)}`)
      .then(() => { if (!cancelled) setState("exists"); })
      .catch((err) => {
        if (cancelled) return;
        const status = err?.response?.status;
        if (status === 404) setState(username.includes("@") ? "missing" : "invalid");
        else setState(status === 400 ? "invalid" : "unknown");
      });
    return () => { cancelled = true; };
  }, [username]);

  return state;
}

export const isNoAccount = (account: AccountState): boolean => account === "missing" || account === "invalid";

/** What the page is about: an account, an address without one, or a name that is no address at all. */
export function accountKindKey(account: AccountState): string {
  if (account === "invalid") return "users.noAccount.invalidKind";
  if (account === "missing") return "users.noAccount.kind";
  return "users.detailKind";
}
