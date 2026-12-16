import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Loader2, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useConfirm } from "@/hooks/use-confirm";
import { useToast } from "@/hooks/use-toast";
import { getDomains, deleteDomain, getDomainAliases, getDomainDkim, getTeamMailboxes, removeDomainAlias } from "./api-client";
import { isMissingRoute } from "@/lib/missing-route";
import { appConfig } from "@/lib/config";
import { probeDomainUsers, USERS_PROBE_LIMIT } from "./details/domain-summary";
import { DkimConfiguration, GetDomainsResponseType, GetTeamMailboxesResponseType } from "./types";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { PaginationControls } from "@/components/custom/pagination-controls";
import ImportDomainsButton from "./import-domains-button";
import CreateDomainButton from "./create-domain-button";
import ListToolbar from "@/components/custom/list-toolbar";
import { CompactList, CompactRow } from "@/components/custom/compact-list";
import { forgetManagedDomains } from "@/hooks/use-managed-domains";

// A server without the DKIM routes holds no DKIM configuration
const lookupDkim = (domain: string): Promise<DkimConfiguration | null> =>
  getDomainDkim(domain).catch((err) => {
    if (isMissingRoute(err)) return null;
    throw err;
  });

// A server without the team mailbox routes holds no team mailbox
const lookupTeamMailboxes = (domain: string): Promise<GetTeamMailboxesResponseType> =>
  getTeamMailboxes(domain).catch((err) => {
    if (isMissingRoute(err)) return [];
    throw err;
  });

const PAGE_LIMIT = Number(import.meta.env.VITE_PAGE_LIMIT) || 50;
const EXAMPLE_USERS = 3;

/** What a domain still holds, as far as the console could check it. */
interface DomainContents {
  users: string[];
  // Sources of the domain aliases pointing to the domain
  aliases: string[];
  // Addresses of the team mailboxes of the domain
  teamMailboxes: string[];
  // Its DKIM configuration, null when it has none or the server has no DKIM routes
  dkim: DkimConfiguration | null;
  // A lookup failed or is not allowed: the contents are not known for sure
  incomplete: boolean;
}

export default function DomainsList() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canCreate = useIsAllowed("PUT", "/domains/{domain}");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}");
  const canListUsers = useIsAllowed("GET", "/users?domain={domain}&{params}");
  // Domain aliases are a mail feature
  const canListAliases = useIsAllowed("GET", "/domains/{domain}/aliases") && appConfig.application === "MAIL";
  // WebAdmin keeps the aliases of a deleted domain as mappings to a domain it no longer hosts
  const canRemoveAliases = useIsAllowed("DELETE", "/domains/{domain}/aliases/{source}");
  // DKIM signing is a mail feature
  const canViewDkim = useIsAllowed("GET", "/domains/{domain}/dkim") && appConfig.application === "MAIL";
  // Team mailboxes are a mail feature
  const canListTeamMailboxes = useIsAllowed("GET", "/domains/{domain}/team-mailboxes") && appConfig.application === "MAIL";
  const [checking, setChecking] = useState<string | null>(null);

  const {
    data: domainsResult,
    isLoading,
    error,
    refresh: refreshList,
  } = useFetchData<GetDomainsResponseType>(getDomains);
  // The user links of the console tell local addresses by these domains
  const refresh = () => {
    forgetManagedDomains();
    refreshList();
  };

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  // The users, team mailboxes and domain aliases the domain still holds, looked up in parallel
  const checkContents = async (domain: string): Promise<DomainContents> => {
    const [users, aliases, teamMailboxes, dkim] = await Promise.allSettled([
      canListUsers ? probeDomainUsers(domain) : Promise.reject(new Error("not allowed")),
      canListAliases ? getDomainAliases(domain) : Promise.resolve([]),
      canListTeamMailboxes ? lookupTeamMailboxes(domain) : Promise.resolve([]),
      canViewDkim ? lookupDkim(domain) : Promise.resolve(null),
    ]);
    return {
      users: users.status === "fulfilled" ? users.value : [],
      aliases: aliases.status === "fulfilled" ? aliases.value.map((alias) => alias.source) : [],
      teamMailboxes: teamMailboxes.status === "fulfilled" ? teamMailboxes.value.map((mailbox) => mailbox.emailAddress) : [],
      dkim: dkim.status === "fulfilled" ? dkim.value : null,
      incomplete: [users, aliases, teamMailboxes, dkim].some((lookup) => lookup.status === "rejected"),
    };
  };

  // "a", "a and b", "a, b and c"
  const joinParts = (parts: string[]) => parts.length <= 1 ? parts.join("")
    : parts.slice(0, -1).join(t("domains.delete.listSeparator")) + t("domains.delete.listLastSeparator") + parts[parts.length - 1];

  const examplesOf = (values: string[]) =>
    values.slice(0, EXAMPLE_USERS).join(", ") + (values.length > EXAMPLE_USERS ? ", …" : "");

  // What the domain still holds, e.g. "2 users (e.g. …), 1 team mailbox (…) and 1 domain alias"; empty when nothing
  const heldParts = ({ users, aliases, teamMailboxes }: DomainContents): string[] => [
    users.length > 0 && t(
      users.length >= USERS_PROBE_LIMIT ? "domains.delete.usersMore" : "domains.delete.users",
      { count: users.length, limit: USERS_PROBE_LIMIT - 1, examples: users.slice(0, EXAMPLE_USERS).join(", ") }
    ),
    teamMailboxes.length > 0 && t("domains.delete.teamMailboxes", { count: teamMailboxes.length, examples: examplesOf(teamMailboxes) }),
    aliases.length > 0 && t("domains.delete.aliases", { count: aliases.length }),
  ].filter((part): part is string => Boolean(part));

  const deleteDialog = (domain: string, contents: DomainContents) => {
    const { users, aliases, teamMailboxes, dkim, incomplete } = contents;
    const aliasCount = aliases.length;
    const held = heldParts(contents);
    const consequences = [
      users.length > 0 && t("domains.delete.usersConsequence", { domain }),
      teamMailboxes.length > 0 && t("domains.delete.teamMailboxesConsequence", { count: teamMailboxes.length }),
      users.length === 0 && aliasCount > 0 && t("domains.delete.aliasesConsequence", { count: aliasCount }),
    ].filter(Boolean).join(" ");
    const couldNotCheck = incomplete && <p className="text-sm text-gray-600">{t("domains.delete.couldNotCheck")}</p>;
    const dkimNote = dkim && <p>{t("domains.delete.dkim", { domain, selector: dkim.selector })}</p>;
    if (held.length === 0) {
      return {
        header: t("domains.deleteDomain", { domain }),
        destructive: true,
        confirmLabel: t("common.delete"),
        message: (
          <div className="space-y-2">
            <p>{t(incomplete ? "domains.delete.confirmUnchecked"
              // Team mailboxes only exist in the mail console
              : appConfig.application === "MAIL" ? "domains.deleteConfirm" : "domains.deleteConfirmCalendar", { domain })}</p>
            {dkimNote}
            {couldNotCheck}
          </div>
        ),
      };
    }
    return {
      header: t("domains.deleteDomain", { domain }),
      destructive: true,
      confirmLabel: t("common.delete"),
      consequence: <>{t("domains.delete.still", { domain, contents: joinParts(held) })} {consequences}</>,
      typeToConfirm: domain,
      typeToConfirmIgnoreCase: true,
      message: (
        <div className="space-y-2">
          <p>{t("domains.delete.confirmBusy", { domain })}</p>
          {aliasCount > 0 && (
            <p>{t(canRemoveAliases ? "domains.delete.aliasesRemoved" : "domains.delete.aliasesKept", { count: aliasCount, aliases: aliases.join(", ") })}</p>
          )}
          {users.length > 0 && (
            <p>
              <Link to={`/users?domain=${encodeURIComponent(domain)}`} className="text-blue-600 hover:underline">
                {t("domains.delete.seeUsers", { domain })}
              </Link>
            </p>
          )}
          {dkimNote}
          {couldNotCheck}
        </div>
      ),
    };
  };

  const handleDelete = async (domain: string) => {
    setChecking(domain);
    let contents: DomainContents;
    try {
      contents = await checkContents(domain);
    } finally {
      setChecking(null);
    }
    const confirmed = await confirm(deleteDialog(domain, contents));
    if (!confirmed) return;
    try {
      // Before the domain, so that a refusal leaves no alias towards a deleted domain
      if (canRemoveAliases) {
        for (const alias of contents.aliases) await removeDomainAlias(domain, alias);
      }
      await deleteDomain(domain);
      toast({ title: t("domains.deleted", { domain }) });
      refresh();
    } catch (err) {
      toast({
        title: t("domains.errorDeleting"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const filtered = useMemo(() => {
    if (!domainsResult) return [];
    const sorted = [...domainsResult].sort((a, b) => a.localeCompare(b));
    if (!search) return sorted;
    const lower = search.toLowerCase();
    return sorted.filter((d) => d.toLowerCase().includes(lower));
  }, [domainsResult, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_LIMIT));
  const paginated = filtered.slice((page - 1) * PAGE_LIMIT, page * PAGE_LIMIT);

  const goToPage = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
  };

  return (
    <div>
      {/* One line: the search, then what can be done to the list */}
      <ListToolbar search={search} onSearch={(value) => { setSearch(value); setPage(1); }} placeholder={t("domains.searchPlaceholder")}>
        {canCreate && <CreateDomainButton existingDomains={domainsResult ?? []} onCreated={refresh} />}
        {canCreate && <ImportDomainsButton onImported={refresh} />}
      </ListToolbar>
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
          <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
          <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
          <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
        </div>
      )}
      {error && <p className="text-red-500 mt-4">{t("common.errorPrefix", { message: error })}</p>}

      {filtered.length > 0 && (
        <PaginationControls
          onFirst={() => goToPage(1)}
          onPrev={() => goToPage(page - 1)}
          onNext={() => goToPage(page + 1)}
          onLast={() => goToPage(totalPages)}
          disabledPrev={page <= 1}
          disabledNext={page >= totalPages}
          label={t("common.page", { page, totalPages, total: filtered.length })}
          total={filtered.length}
        />
      )}
      <CompactList>
        {paginated.map((domain, index) => (
          <CompactRow key={domain} number={(page - 1) * PAGE_LIMIT + index + 1}>
            <Link
              to={`/domains/domain/${encodeURIComponent(domain)}`}
              className="min-w-0 break-all text-blue-600 hover:underline"
            >
              {domain}
            </Link>
            {canDelete && (
              <button
                onClick={() => handleDelete(domain)}
                disabled={checking !== null}
                className="ml-auto shrink-0 -my-1.5 p-1.5 rounded-md hover:bg-gray-200 disabled:opacity-60"
                title={t("domains.deleteDomain", { domain })}
                aria-label={t("domains.deleteDomain", { domain })}
              >
                {checking === domain
                  ? <Loader2 className="w-4 h-4 text-red-600 animate-spin" aria-hidden="true" />
                  : <Trash2 className="w-4 h-4 text-red-600" aria-hidden="true" />}
              </button>
            )}
          </CompactRow>
        ))}
      </CompactList>
      {search && domainsResult && filtered.length === 0 && (
        <p className="text-gray-500 mt-4 [overflow-wrap:anywhere]">{t("domains.noMatch", { query: search })}</p>
      )}
    </div>
  );
}
