import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import axios from "axios";
import { Plus, Trash2, Pencil, AlertTriangle, Loader2, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import {
  getDomainContacts,
  getDomainContact,
  createDomainContact,
  updateDomainContact,
  deleteDomainContact,
  getTeamMailboxes,
} from "../api-client";
import { DomainContact, GetTeamMailboxesResponseType, TeamMailbox } from "../types";
import type { TeamMailboxContactChange } from "./domain-team-mailboxes";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import { useReturnFocus } from "@/hooks/use-return-focus";
import ErrorDisplayer from "@/components/custom/error-displayer";
import HintTooltip from "@/components/custom/hint-tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PaginationControls } from "@/components/custom/pagination-controls";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";

const PAGE_LIMIT = Number(import.meta.env.VITE_PAGE_LIMIT) || 50;

interface Props {
  domain: string;
  /** The latest team mailbox created or deleted on the page: its contact follows it. */
  teamMailboxChange?: TeamMailboxContactChange | null;
}

// The contact listing is served by an eventually consistent search index: a refetch right after a
// write still answers the previous state. Local writes are thus overlaid on top of the fetched list.
interface LocalChanges {
  added: string[];
  removed: string[];
}

const NO_LOCAL_CHANGES: LocalChanges = { added: [], removed: [] };

const withAdded = (changes: LocalChanges, email: string): LocalChanges => ({
  added: [...changes.added.filter((e) => e !== email), email],
  removed: changes.removed.filter((e) => e !== email),
});

const withRemoved = (changes: LocalChanges, email: string): LocalChanges => ({
  added: changes.added.filter((e) => e !== email),
  removed: [...changes.removed.filter((e) => e !== email), email],
});

const applyLocalChanges = (fetched: string[], changes: LocalChanges): string[] => {
  const removed = new Set(changes.removed);
  return [...new Set([...fetched, ...changes.added])].filter((email) => !removed.has(email));
};

// The contact of a team mailbox is created and removed together with it: the server refuses its deletion
const isTeamMailboxConflict = (err: unknown) => axios.isAxiosError(err) && err.response?.status === 409;

const NO_TEAM_MAILBOXES: GetTeamMailboxesResponseType = [];

const byEmailAddress = (teamMailboxes: GetTeamMailboxesResponseType): Map<string, TeamMailbox> =>
  new Map(teamMailboxes.map((mailbox) => [mailbox.emailAddress.toLowerCase(), mailbox]));

const teamMailboxPath = (domain: string, mailbox: TeamMailbox) =>
  `/domains/domain/${encodeURIComponent(domain)}/team-mailbox/${encodeURIComponent(mailbox.name)}`;

export default function DomainContacts({ domain, teamMailboxChange }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const editIdPrefix = useId();
  const createIdPrefix = useId();
  const canView = useIsAllowed("GET", "/domains/{domain}/contacts");
  const canCreate = useIsAllowed("POST", "/domains/{domain}/contacts");
  const canEdit = useIsAllowed("PUT", "/domains/{domain}/contacts/{username}");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}/contacts/{username}");
  const canListTeamMailboxes = useIsAllowed("GET", "/domains/{domain}/team-mailboxes");

  const fetchContacts = useCallback(() => getDomainContacts(domain), [domain]);
  const { data: fetchedContacts, isLoading, error, refresh } = useFetchData<string[]>(canView ? fetchContacts : null);
  const [localChanges, setLocalChanges] = useState<LocalChanges>(NO_LOCAL_CHANGES);
  useEffect(() => setLocalChanges(NO_LOCAL_CHANGES), [domain]);
  const fetchTeamMailboxes = useCallback(() => getTeamMailboxes(domain), [domain]);
  // Bumped whenever the team mailbox list is known stale: the hook fetches it again, and reports a
  // failure like the first fetch would, instead of an unhandled promise left to the caller
  const [teamMailboxesVersion, setTeamMailboxesVersion] = useState(0);
  const refetchTeamMailboxes = () => setTeamMailboxesVersion((version) => version + 1);
  const { data: teamMailboxes } = useFetchData<GetTeamMailboxesResponseType>(
    canView && canListTeamMailboxes ? fetchTeamMailboxes : null,
    teamMailboxesVersion
  );
  // The server creates and removes the contact of a team mailbox with it; like a local write, the
  // change is overlaid since the index may not show it yet, and the badges are fetched again
  useEffect(() => {
    if (!teamMailboxChange) return;
    const { added, removed } = teamMailboxChange;
    setLocalChanges((changes) => {
      const withAddition = added ? withAdded(changes, added) : changes;
      return removed ? withRemoved(withAddition, removed) : withAddition;
    });
    setTeamMailboxesVersion((version) => version + 1);
  }, [teamMailboxChange]);
  const teamMailboxOf = useMemo(() => {
    const index = byEmailAddress(teamMailboxes ?? NO_TEAM_MAILBOXES);
    return (email: string) => index.get(email.toLowerCase());
  }, [teamMailboxes]);
  const contacts = useMemo(
    () => fetchedContacts && applyLocalChanges(fetchedContacts, localChanges),
    [fetchedContacts, localChanges]
  );

  const [open, setOpen, openContentId] = useSectionOpen("contacts");
  const [showCreate, setShowCreate] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createFirstname, setCreateFirstname] = useState("");
  const [createSurname, setCreateSurname] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // View modal
  const [viewContact, setViewContact] = useState<DomainContact | null>(null);
  const [viewLoading, setViewLoading] = useState(false);

  // Edit modal
  const [editContact, setEditContact] = useState<DomainContact | null>(null);
  const [editFirstname, setEditFirstname] = useState("");
  const [editSurname, setEditSurname] = useState("");
  const [saving, setSaving] = useState(false);

  // Both modals are controlled: bring the focus back to the row control that opened them
  const { rememberFocus, restoreFocus } = useReturnFocus();

  const filtered = useMemo(() => {
    if (!contacts) return [];
    const sorted = [...contacts].sort((a, b) => a.localeCompare(b));
    if (!search) return sorted;
    const lower = search.toLowerCase();
    return sorted.filter((c) => c.toLowerCase().includes(lower));
  }, [contacts, search]);

  // WebAdmin upserts: creating a listed contact would silently replace its names (#900)
  const isAlreadyContact = useMemo(() => {
    const typed = createEmail.trim().toLowerCase();
    return !!typed && !!contacts?.some((email) => email.toLowerCase() === typed);
  }, [contacts, createEmail]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_LIMIT));
  const paginated = filtered.slice((page - 1) * PAGE_LIMIT, page * PAGE_LIMIT);

  const goToPage = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
  };

  if (!canView) return null;

  // Extract username part from email (part before @)
  const usernameFromEmail = (email: string) => email.split("@")[0] || email;

  // A refusal is shown in the modal, which then stays open with the typed values
  const handleCreate = async () => {
    const email = createEmail.trim();
    const payload: { emailAddress: string; firstname?: string; surname?: string } = { emailAddress: email };
    if (createFirstname.trim()) payload.firstname = createFirstname.trim();
    if (createSurname.trim()) payload.surname = createSurname.trim();
    await createDomainContact(domain, payload);
    toast({ title: t("domains.contacts.created") });
    setCreateEmail("");
    setCreateFirstname("");
    setCreateSurname("");
    setLocalChanges((changes) => withAdded(changes, email));
  };

  const handleDelete = async (email: string) => {
    const confirmed = await confirm({
      header: t("domains.contacts.deleteTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: t("domains.contacts.deleteConfirm", { email, domain }),
    });
    if (!confirmed) return;
    try {
      await deleteDomainContact(domain, usernameFromEmail(email));
      toast({ title: t("domains.contacts.deleted") });
      setLocalChanges((changes) => withRemoved(changes, email));
    } catch (err) {
      const conflict = isTeamMailboxConflict(err);
      toast({
        title: t(conflict ? "domains.contacts.teamMailbox.deleteRefused" : "domains.contacts.errorDeleting"),
        description: <ErrorDisplayer error={err} />,
      });
      // The team mailbox list was stale: mark the contact now
      if (conflict) refetchTeamMailboxes();
    }
  };

  const openView = async (email: string) => {
    rememberFocus();
    setViewLoading(true);
    setViewContact(null);
    try {
      const contact = await getDomainContact(domain, usernameFromEmail(email));
      setViewContact(contact);
    } catch (err) {
      toast({
        title: t("domains.contacts.errorUpdating"),
        description: <ErrorDisplayer error={err} />,
      });
    } finally {
      setViewLoading(false);
    }
  };

  const openEdit = (contact: DomainContact) => {
    setViewContact(null);
    setEditContact(contact);
    setEditFirstname(contact.firstname ?? "");
    setEditSurname(contact.surname ?? "");
  };

  const openEditFromList = async (email: string) => {
    rememberFocus();
    try {
      const contact = await getDomainContact(domain, usernameFromEmail(email));
      setEditContact(contact);
      setEditFirstname(contact.firstname ?? "");
      setEditSurname(contact.surname ?? "");
    } catch (err) {
      toast({
        title: t("domains.contacts.errorUpdating"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const handleUpdate = async () => {
    if (!editContact) return;
    setSaving(true);
    try {
      const payload: { firstname?: string; surname?: string } = {};
      payload.firstname = editFirstname.trim();
      payload.surname = editSurname.trim();
      await updateDomainContact(domain, usernameFromEmail(editContact.emailAddress), payload);
      toast({ title: t("domains.contacts.updated") });
      setEditContact(null);
      await refresh();
    } catch (err) {
      toast({
        title: t("domains.contacts.errorUpdating"),
        description: <ErrorDisplayer error={err} />,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t("domains.contacts.title")}
          {contacts && (
            <span className="text-sm font-normal text-gray-500">
              ({contacts.length})
            </span>
          )}
        </SectionToggle>
        {canCreate && (
          <button
            onClick={() => { setOpen(true); setCreateEmail(""); setCreateFirstname(""); setCreateSurname(""); setShowCreate(true); }}
            className="p-1 rounded-md hover:bg-gray-200 transition"
            title={t("domains.contacts.createButton")}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div id={openContentId} className="mt-2">
          <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-md mb-3 text-sm text-amber-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{t("domains.contacts.ldapNotice")}</span>
          </div>

          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
              <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
            </div>
          )}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}

          {contacts && (
            <div>
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder={t("domains.contacts.searchPlaceholder")}
                className="w-full px-4 py-2 border rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />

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

              {paginated.map((email, index) => {
                const teamMailbox = teamMailboxOf(email);
                return (
                <div
                  key={email}
                  className="p-4 bg-gray-50 rounded-2 my-2 flex justify-between items-center gap-2 cursor-pointer hover:bg-gray-100 transition"
                  onClick={() => openView(email)}
                >
                  <h4 className="min-w-0 text-sm font-medium leading-none break-all">
                    <span className="text-gray-500 mr-2">{(page - 1) * PAGE_LIMIT + index + 1}/</span>{" "}
                    {/* A real button (the row itself holds the edit and remove buttons) so the detail opens from the keyboard */}
                    <button
                      type="button"
                      className="text-left rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      onClick={(e) => { e.stopPropagation(); openView(email); }}
                    >
                      {email}
                    </button>
                    {teamMailbox && <>{" "}<TeamMailboxBadge domain={domain} mailbox={teamMailbox} /></>}
                  </h4>
                  <div className="flex shrink-0 gap-1">
                    {canEdit && (
                      <button
                        onClick={(e) => { e.stopPropagation(); openEditFromList(email); }}
                        className="p-2 rounded-md hover:bg-gray-200"
                        title={t("domains.contacts.editTooltip")}
                        aria-label={t("domains.contacts.editNamed", { item: email })}
                      >
                        <Pencil className="w-4 h-4 text-blue-600" />
                      </button>
                    )}
                    {canDelete && teamMailbox && <UndeletableContactButton email={email} mailbox={teamMailbox} />}
                    {canDelete && !teamMailbox && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(email); }}
                        className="p-2 rounded-md hover:bg-gray-200"
                        title={t("domains.contacts.removeTooltip")}
                        aria-label={t("domains.contacts.removeNamed", { item: email })}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
              {contacts.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("domains.contacts.empty")}</p>
              )}
              {contacts.length > 0 && filtered.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("domains.contacts.noResults")}</p>
              )}
            </div>
          )}
        </div>
      )}

      <FormDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title={t("domains.contacts.newTitle")}
        submitLabel={t("common.create")}
        submitDisabled={!createEmail.trim() || isAlreadyContact}
        onSubmit={handleCreate}
      >
        <div>
          <label htmlFor={`${createIdPrefix}-email`} className="text-sm font-medium">{t("domains.contacts.email")}</label>
          <input
            id={`${createIdPrefix}-email`}
            type="email"
            autoFocus
            value={createEmail}
            onChange={(e) => setCreateEmail(e.target.value)}
            placeholder={t("domains.contacts.emailPlaceholder")}
            aria-invalid={isAlreadyContact || undefined}
            aria-describedby={isAlreadyContact ? `${createIdPrefix}-email-hint` : undefined}
            className={FIELD_CLASS}
          />
          {isAlreadyContact && (
            <p id={`${createIdPrefix}-email-hint`} className="mt-1 text-xs text-red-600">
              {t("domains.contacts.alreadyExists", { email: createEmail.trim(), domain })}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${createIdPrefix}-firstname`} className="text-sm font-medium">{t("domains.contacts.firstname")}</label>
          <input
            id={`${createIdPrefix}-firstname`}
            type="text"
            value={createFirstname}
            onChange={(e) => setCreateFirstname(e.target.value)}
            placeholder={t("domains.contacts.firstnamePlaceholder")}
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <label htmlFor={`${createIdPrefix}-surname`} className="text-sm font-medium">{t("domains.contacts.surname")}</label>
          <input
            id={`${createIdPrefix}-surname`}
            type="text"
            value={createSurname}
            onChange={(e) => setCreateSurname(e.target.value)}
            placeholder={t("domains.contacts.surnamePlaceholder")}
            className={FIELD_CLASS}
          />
        </div>
      </FormDialog>

      {/* View modal */}
      <Dialog open={!!viewContact || viewLoading} onOpenChange={(v) => { if (!v) { setViewContact(null); setViewLoading(false); } }}>
        <DialogContent aria-describedby={undefined}
          className="max-w-md"
          // Switching to the edit modal: the focus goes there, and back to the row once it closes
          onCloseAutoFocus={(e) => (editContact ? e.preventDefault() : restoreFocus(e))}
        >
          <DialogHeader>
            <DialogTitle>{t("domains.contacts.detailTitle")}</DialogTitle>
          </DialogHeader>
          {viewLoading && !viewContact && (
            <div className="flex justify-center py-4">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          )}
          {viewContact && (
            <div className="space-y-3 text-sm">
              <Row label={t("domains.contacts.id")} value={viewContact.id} />
              <Row label={t("domains.contacts.email")} value={viewContact.emailAddress} />
              <Row label={t("domains.contacts.firstname")} value={viewContact.firstname || "—"} />
              <Row label={t("domains.contacts.surname")} value={viewContact.surname || "—"} />
              <TeamMailboxRow domain={domain} mailbox={teamMailboxOf(viewContact.emailAddress)} />
              {canEdit && (
                <div className="flex justify-end pt-2">
                  <Button size="sm" onClick={() => openEdit(viewContact)}>
                    <Pencil className="w-4 h-4 mr-1" />
                    {t("common.edit")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit modal */}
      <Dialog open={!!editContact} onOpenChange={(v) => { if (!v) setEditContact(null); }}>
        <DialogContent aria-describedby={undefined} className="max-w-md" onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>{t("domains.contacts.editTitle", { email: editContact?.emailAddress })}</DialogTitle>
          </DialogHeader>
          {editContact && (
            <div className="space-y-3">
              <div>
                <label htmlFor={`${editIdPrefix}-firstname`} className="text-sm font-medium">{t("domains.contacts.firstname")}</label>
                <input
                  id={`${editIdPrefix}-firstname`}
                  type="text"
                  value={editFirstname}
                  onChange={(e) => setEditFirstname(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label htmlFor={`${editIdPrefix}-surname`} className="text-sm font-medium">{t("domains.contacts.surname")}</label>
                <input
                  id={`${editIdPrefix}-surname`}
                  type="text"
                  value={editSurname}
                  onChange={(e) => setEditSurname(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleUpdate()}
                  className="w-full mt-1 px-3 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setEditContact(null)}>
                  {t("common.cancel")}
                </Button>
                <Button size="sm" onClick={handleUpdate} disabled={saving}>
                  {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
                  {t("common.save")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="text-gray-500 font-medium min-w-[80px]">{label}:</span>
      <span className="break-all">{value}</span>
    </div>
  );
}

function TeamMailboxRow({ domain, mailbox }: { domain: string; mailbox?: TeamMailbox }) {
  const { t } = useTranslation();
  if (!mailbox) return null;
  return (
    <div className="flex gap-2">
      <span className="text-gray-500 font-medium min-w-[80px]">{t("domains.contacts.teamMailbox.label")}:</span>
      <TeamMailboxBadge domain={domain} mailbox={mailbox} />
    </div>
  );
}

function TeamMailboxBadge({ domain, mailbox }: { domain: string; mailbox: TeamMailbox }) {
  const { t } = useTranslation();
  return (
    <Link
      to={teamMailboxPath(domain, mailbox)}
      onClick={(e) => e.stopPropagation()}
      className="ml-2 inline-block text-xs font-normal rounded px-1.5 py-0.5 bg-blue-50 text-blue-700 hover:underline whitespace-nowrap"
      aria-label={t("domains.contacts.teamMailbox.badgeNamed", { name: mailbox.name })}
    >
      {t("domains.contacts.teamMailbox.badge")}
    </Link>
  );
}

// Disabled, the reason being shown on hover, focus and tap, and given as the button's accessible description
function UndeletableContactButton({ email, mailbox }: { email: string; mailbox: TeamMailbox }) {
  const { t } = useTranslation();
  const hintId = useId();
  const hint = t("domains.contacts.teamMailbox.undeletable", { name: mailbox.emailAddress });
  return (
    // The tap showing the hint must not open the contact details of the row
    <span onClick={(e) => e.stopPropagation()}>
      <HintTooltip hint={hint} className="inline-flex rounded-md cursor-not-allowed">
        <button
          type="button"
          disabled
          aria-label={t("domains.contacts.removeNamed", { item: email })}
          aria-describedby={hintId}
          className="p-2 rounded-md opacity-40 pointer-events-none"
        >
          <Trash2 className="w-4 h-4 text-gray-400" />
        </button>
      </HintTooltip>
      <span id={hintId} hidden>{hint}</span>
    </span>
  );
}
