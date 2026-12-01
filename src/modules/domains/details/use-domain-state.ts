import { useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";

/**
 * Whether the domain of a domain page is managed: the server answers 2xx or 404 to the check of
 * /domains/{domain}. Like the account check of the user page, the request is not gated and
 * any other answer (refused, network or server error) is "unknown", where the page renders as
 * usual rather than hiding data on a transient failure.
 */
export type DomainState = "checking" | "exists" | "missing" | "unknown";

/**
 * How the domain is checked: James WebAdmin answers HEAD, while the Twake Calendar side service
 * answers 200 to HEAD of any domain and only tells a missing one on GET.
 */
export type DomainCheckMethod = "head" | "get";

/** Whether a domain page renders its sections, or only its header while checking or once the domain is missing. */
export function showsDomainSections(state: DomainState): boolean {
  return state === "exists" || state === "unknown";
}

export function useDomainState(domain: string, method: DomainCheckMethod = "head"): DomainState {
  const [state, setState] = useState<DomainState>("checking");

  useEffect(() => {
    let cancelled = false;
    setState("checking");
    apiClient[method](`/domains/${encodeURIComponent(domain)}`)
      .then(() => { if (!cancelled) setState("exists"); })
      .catch((err) => {
        if (!cancelled) setState(err?.response?.status === 404 ? "missing" : "unknown");
      });
    return () => { cancelled = true; };
  }, [domain, method]);

  return state;
}
