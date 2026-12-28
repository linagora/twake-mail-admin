import { useCallback, useId, useMemo, useState } from "react";
import { Check, Loader2, Minus, Pencil, Plus, Save, Trash2, Users, X } from "lucide-react";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useSearchPagination } from "@/hooks/use-search-pagination";
import { ListSearchPagination } from "@/components/custom/list-search-pagination";
import { useFetchData } from "@/hooks/use-fetch-data";
import { getTeamCalendars, createTeamCalendar, updateTeamCalendar, deleteTeamCalendar, getTeamCalendarMembers, updateTeamCalendarMembers, getTeamCalendarEventCount, exportTeamCalendar, importTeamCalendar, setTeamCalendarPublicRight } from "../api-client";
import { TeamCalendar, TeamCalendarMember, TeamCalendarMemberRole, TeamCalendarShareSetEntry, TeamCalendarShareUpdate } from "../types";
import DomainCalendarControls, { DomainCalendarApi } from "./domain-calendar-controls";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import { UserExistsStatus, isOfOtherDomain, useCheckUserExists } from "@/hooks/use-check-user-exists";
import ErrorDisplayer from "@/components/custom/error-displayer";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { SectionToggle, useSectionFact, useSectionOpen } from "@/components/custom/collapsible-section";
import SharedWithChip from "@/components/custom/shared-with-chip";
import { StagedChangesNotice, blocksSave, useDiscardGuard } from "@/components/custom/staged-changes";
import UserSuggestInput from "@/components/custom/user-suggest-input";
import CalendarNameHint from "./calendar-name-hint";
import { calendarNameProblem, optionalCalendarNameProblem, shownCalendarNameProblem } from "../calendar-name";

const ROLE_OPTIONS: TeamCalendarMemberRole[] = ["viewer", "member", "manager"];

function roleToShareEntry(href: string, role: TeamCalendarMemberRole): TeamCalendarShareSetEntry {
  const entry: TeamCalendarShareSetEntry = { "dav:href": href };
  if (role === "viewer") entry["dav:read"] = true;
  else if (role === "member") entry["dav:read-write"] = true;
  else entry["dav:administration"] = true;
  return entry;
}

const searchable = (teamCalendar: TeamCalendar) => [teamCalendar.name, teamCalendar.displayName];

const CONTENT_API: DomainCalendarApi = {
  count: getTeamCalendarEventCount,
  exportCalendar: exportTeamCalendar,
  importCalendar: importTeamCalendar,
  setPublicRight: setTeamCalendarPublicRight,
};

interface Props {
  domain: string;
  defaultOpen?: boolean;
}

export default function CalendarDomainTeamCalendars({ domain, defaultOpen = false }: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canView = useIsAllowed("GET", "/domains/{domain}/team-calendars");
  const canCreate = useIsAllowed("POST", "/domains/{domain}/team-calendars");
  const canUpdate = useIsAllowed("PATCH", "/domains/{domain}/team-calendars/{teamCalendarId}");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}/team-calendars/{teamCalendarId}");
  const canViewMembers = useIsAllowed("GET", "/domains/{domain}/team-calendars/{teamCalendarId}/members");
  const canManageMembers = useIsAllowed("POST", "/domains/{domain}/team-calendars/{teamCalendarId}/members/invitee");
  const contentPermissions = {
    count: useIsAllowed("GET", "/domains/{domain}/team-calendars/{teamCalendarId}/eventCount"),
    export: useIsAllowed("POST", "/domains/{domain}/team-calendars/{teamCalendarId}?action=export"),
    import: useIsAllowed("POST", "/domains/{domain}/team-calendars/{teamCalendarId}?action=import"),
    publicRight: useIsAllowed("POST", "/domains/{domain}/team-calendars/{teamCalendarId}/publicRight"),
  };

  const fetchTeamCalendars = useCallback(() => getTeamCalendars(domain), [domain]);
  const { data: teamCalendars, isLoading, error, refresh } = useFetchData<TeamCalendar[]>(canView ? fetchTeamCalendars : null);

  const [open, setOpen, openContentId] = useSectionOpen("team-calendars", defaultOpen);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [membersCalendar, setMembersCalendar] = useState<TeamCalendar | null>(null);
  // Bumped once members are saved: the chips of the rows read them again
  const [membersRevision, setMembersRevision] = useState(0);

  const sorted = useMemo(() => {
    if (!teamCalendars) return [];
    return [...teamCalendars].sort((a, b) => a.name.localeCompare(b.name));
  }, [teamCalendars]);
  const { search, setSearch, filtered, paginated, page, totalPages, offset, goToPage } = useSearchPagination(sorted, searchable);
  // For the summary of the page
  useSectionFact("team-calendars", teamCalendars ? sorted.length : undefined);

  if (!canView) return null;

  // The side service refuses a blank name or display name, or one holding a control character (400);
  // a display name left blank is the name
  const newNameProblem = calendarNameProblem(newName);
  const newDisplayNameProblem = optionalCalendarNameProblem(newDisplayName);
  const editDisplayNameProblem = calendarNameProblem(editDisplayName);

  const closeCreate = () => {
    setShowCreate(false);
    setNewName("");
    setNewDisplayName("");
  };

  // Throws on a refusal: the modal shows it and keeps the typed values
  const handleAdd = async () => {
    const name = newName.trim();
    if (newNameProblem || newDisplayNameProblem) return;
    await createTeamCalendar(domain, { name, displayName: newDisplayName.trim() || name });
    toast({ title: t("domains.teamCalendars.created") });
    closeCreate();
    await refresh();
  };

  const startEdit = (teamCalendar: TeamCalendar) => {
    setEditingId(teamCalendar.id);
    setEditDisplayName(teamCalendar.displayName);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDisplayName("");
  };

  const handleUpdate = async (teamCalendar: TeamCalendar) => {
    const displayName = editDisplayName.trim();
    if (editDisplayNameProblem) return;
    try {
      await updateTeamCalendar(domain, teamCalendar.id, { displayName });
      toast({ title: t("domains.teamCalendars.updated") });
      cancelEdit();
      await refresh();
    } catch (err) {
      toast({ title: t("domains.teamCalendars.errorUpdating"), description: <ErrorDisplayer error={err} /> });
    }
  };

  const handleRemove = async (teamCalendar: TeamCalendar) => {
    const confirmed = await confirm({
      header: t("domains.teamCalendars.deleteTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: t("domains.teamCalendars.deleteConfirm", { name: teamCalendar.name }),
    });
    if (!confirmed) return;
    try {
      await deleteTeamCalendar(domain, teamCalendar.id);
      toast({ title: t("domains.teamCalendars.deleted") });
      await refresh();
    } catch (err) {
      toast({ title: t("domains.teamCalendars.errorDeleting"), description: <ErrorDisplayer error={err} /> });
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t("domains.teamCalendars.title")}
          {teamCalendars && (
            <span className="text-sm font-normal text-gray-500">({sorted.length})</span>
          )}
        </SectionToggle>
        {canCreate && (
          <button
            onClick={() => { setOpen(true); setShowCreate(true); }} className="p-1 rounded-md hover:bg-gray-200 transition" title={t("domains.teamCalendars.addTooltip")}>
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div id={openContentId} className="mt-2">
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
              <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
            </div>
          )}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}

          {teamCalendars && (
            <div>
              <ListSearchPagination
                search={search}
                onSearch={setSearch}
                placeholder={t("domains.teamCalendars.searchPlaceholder")}
                page={page}
                totalPages={totalPages}
                total={filtered.length}
                goToPage={goToPage}
              />
              {paginated.map((teamCalendar, index) => (
                <div key={teamCalendar.id} className="p-4 bg-gray-50 rounded-2 my-2 flex flex-wrap justify-between items-center gap-2 transition-colors hover:bg-gray-100">
                  {/* Wide enough to stay readable: on a phone the actions wrap under the name instead of squeezing it */}
                  <div className="flex-1 min-w-48">
                    {editingId === teamCalendar.id ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-500">{offset + index + 1}/</span>
                          <span className="text-sm font-medium">{teamCalendar.name}</span>
                          <input type="text" value={editDisplayName} onChange={(e) => setEditDisplayName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") handleUpdate(teamCalendar); if (e.key === "Escape") cancelEdit(); }}
                            autoFocus placeholder={t("domains.teamCalendars.displayNamePlaceholder")}
                            aria-label={t("domains.teamCalendars.displayNameLabel")}
                            aria-invalid={shownCalendarNameProblem(editDisplayName, editDisplayNameProblem) !== null}
                            aria-describedby={`${idPrefix}-editDisplayName-hint`}
                            className="flex-1 px-3 py-1.5 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500" />
                        </div>
                        <CalendarNameHint id={`${idPrefix}-editDisplayName-hint`} problem={shownCalendarNameProblem(editDisplayName, editDisplayNameProblem)} />
                      </>
                    ) : (
                      <h4 className="text-sm font-medium leading-snug break-words">
                        <span className="text-gray-500 mr-2">{offset + index + 1}/</span>{" "}
                        {teamCalendar.name}
                        {teamCalendar.displayName && teamCalendar.displayName !== teamCalendar.name && (
                          <>{" "}<span className="text-xs text-muted-foreground ml-2">{teamCalendar.displayName}</span></>
                        )}
                        {canViewMembers && (
                          <>{" "}<span className="ml-2 align-middle">
                            <MembersChip domain={domain} teamCalendar={teamCalendar} revision={membersRevision} onOpen={() => setMembersCalendar(teamCalendar)} />
                          </span></>
                        )}
                      </h4>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    {editingId === teamCalendar.id ? (
                      <>
                        <button onClick={() => handleUpdate(teamCalendar)} disabled={editDisplayNameProblem !== null}
                          className="p-2 rounded-md hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed" title={t("common.save")}>
                          <Check className="w-4 h-4 text-green-600" />
                        </button>
                        <button onClick={cancelEdit} className="p-2 rounded-md hover:bg-gray-200" title={t("common.cancel")}>
                          <X className="w-4 h-4 text-gray-600" />
                        </button>
                      </>
                    ) : (
                      <>
                        <DomainCalendarControls
                          domain={domain}
                          calendarId={teamCalendar.id}
                          name={teamCalendar.displayName || teamCalendar.name}
                          permissions={contentPermissions}
                          api={CONTENT_API}
                          labels="domains.teamCalendars"
                        />
                        {canViewMembers && (
                          <button onClick={() => setMembersCalendar(teamCalendar)} className="p-2 rounded-md hover:bg-gray-200" title={t("domains.teamCalendars.members.tooltip")}>
                            <Users className="w-4 h-4 text-gray-600" />
                          </button>
                        )}
                        {canUpdate && (
                          <button onClick={() => startEdit(teamCalendar)} className="p-2 rounded-md hover:bg-gray-200" title={t("domains.teamCalendars.editTooltip")}>
                            <Pencil className="w-4 h-4 text-gray-600" />
                          </button>
                        )}
                        {canDelete && (
                          <button onClick={() => handleRemove(teamCalendar)} className="p-2 rounded-md hover:bg-gray-200" title={t("domains.teamCalendars.deleteTooltip")}>
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
              {sorted.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("domains.teamCalendars.empty")}</p>
              )}
              {sorted.length > 0 && filtered.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("common.noSearchResults")}</p>
              )}
            </div>
          )}
        </div>
      )}

      {membersCalendar && (
        <MembersModal
          domain={domain}
          teamCalendar={membersCalendar}
          canManage={canManageMembers}
          onSaved={() => setMembersRevision((revision) => revision + 1)}
          onClose={() => setMembersCalendar(null)}
        />
      )}

      <FormDialog
        open={showCreate}
        onClose={closeCreate}
        title={t("domains.teamCalendars.newTitle")}
        submitLabel={t("common.create")}
        submitDisabled={newNameProblem !== null || newDisplayNameProblem !== null}
        onSubmit={handleAdd}
      >
        <div>
          <label htmlFor={`${idPrefix}-newName`} className="text-sm font-medium">{t("domains.teamCalendars.nameLabel")} <span className="text-red-500">*</span></label>
          <input id={`${idPrefix}-newName`} autoFocus type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
            aria-invalid={shownCalendarNameProblem(newName, newNameProblem) !== null} aria-describedby={`${idPrefix}-newName-hint`}
            placeholder={t("domains.teamCalendars.namePlaceholder")} className={FIELD_CLASS} />
          <CalendarNameHint id={`${idPrefix}-newName-hint`} problem={shownCalendarNameProblem(newName, newNameProblem)} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-newDisplayName`} className="text-sm font-medium">{t("domains.teamCalendars.displayNameLabel")}</label>
          <input id={`${idPrefix}-newDisplayName`} type="text" value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)}
            aria-invalid={newDisplayNameProblem !== null} aria-describedby={`${idPrefix}-newDisplayName-hint`}
            placeholder={t("domains.teamCalendars.displayNamePlaceholder")} className={FIELD_CLASS} />
          <CalendarNameHint id={`${idPrefix}-newDisplayName-hint`} problem={newDisplayNameProblem} />
        </div>
      </FormDialog>
    </div>
  );
}

/**
 * How many members a team calendar has, on its row, listing them with their role on hover and
 * opening the Members dialog. Read once per listed row; nothing shown while loading or on error.
 */
function MembersChip({ domain, teamCalendar, revision, onOpen }: {
  domain: string;
  teamCalendar: TeamCalendar;
  revision: number;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const fetchMembers = useCallback(() => getTeamCalendarMembers(domain, teamCalendar.id), [domain, teamCalendar.id]);
  const { data: members } = useFetchData<TeamCalendarMember[]>(fetchMembers, revision);
  if (!members) return null;
  return (
    <SharedWithChip
      sharees={members.map((member) => ({ label: member.username, right: t(`domains.teamCalendars.members.roles.${member.role}`) }))}
      text={t("domains.teamCalendars.membersCount", { count: members.length })}
      onOpen={onOpen}
    />
  );
}

function MembersModal({
  domain,
  teamCalendar,
  canManage,
  onSaved,
  onClose,
}: {
  domain: string;
  teamCalendar: TeamCalendar;
  canManage: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const roleHintId = useId();
  const { toast } = useToast();

  const fetchMembers = useCallback(
    () => getTeamCalendarMembers(domain, teamCalendar.id),
    [domain, teamCalendar.id],
  );
  const { data: members, isLoading, error } = useFetchData<TeamCalendarMember[]>(fetchMembers);

  const [removals, setRemovals] = useState<Set<string>>(new Set());
  const [changes, setChanges] = useState<Record<string, TeamCalendarMemberRole>>({});
  const [additions, setAdditions] = useState<{ username: string; role: TeamCalendarMemberRole }[]>([]);
  const [newUser, setNewUser] = useState("");
  const [newRole, setNewRole] = useState<TeamCalendarMemberRole>("viewer");
  const [saving, setSaving] = useState(false);

  const status = useCheckUserExists(newUser);
  const existing = members ?? [];

  const trimmedUser = newUser.trim();
  // The side service refuses (400 "Member must belong to domain") a user of another domain
  const otherDomain = isOfOtherDomain(trimmedUser, domain);
  const isDuplicate =
    existing.some((m) => m.username === trimmedUser && !removals.has(m.username)) ||
    additions.some((a) => a.username === trimmedUser);
  const canAdd = canManage && status === "exists" && !otherDomain && !isDuplicate;

  const toggleRemoval = (username: string) => {
    setRemovals((prev) => {
      const next = new Set(prev);
      if (next.has(username)) next.delete(username);
      else next.add(username);
      return next;
    });
  };

  const changeRole = (member: TeamCalendarMember, role: TeamCalendarMemberRole) => {
    setChanges((prev) => {
      const next = { ...prev };
      if (role === member.role) delete next[member.username];
      else next[member.username] = role;
      return next;
    });
  };

  const changedUsers = Object.keys(changes).filter((username) => !removals.has(username));
  const hasChanges = additions.length > 0 || removals.size > 0 || changedUsers.length > 0;

  // An address typed but not added is added on Apply when valid, and blocks Apply otherwise
  const pending = canAdd ? [{ username: trimmedUser, role: newRole }] : [];
  const stagedCount = additions.length + removals.size + changedUsers.length;
  const blocking = blocksSave(newUser, canAdd);
  const requestClose = useDiscardGuard(stagedCount + pending.length, onClose);

  const handleStageAdd = () => {
    if (!canAdd) return;
    setAdditions((prev) => [...prev, { username: trimmedUser, role: newRole }]);
    setNewUser("");
    setNewRole("viewer");
  };

  const handleApply = async () => {
    const share: TeamCalendarShareUpdate = {};
    const setEntries = [
      ...[...additions, ...pending].map((a) => roleToShareEntry(`mailto:${a.username}`, a.role)),
      ...changedUsers.map((username) => roleToShareEntry(`mailto:${username}`, changes[username])),
    ];
    if (setEntries.length) share.set = setEntries;
    if (removals.size) share.remove = [...removals].map((username) => ({ "dav:href": `mailto:${username}` }));
    if (!share.set && !share.remove) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await updateTeamCalendarMembers(domain, teamCalendar.id, share);
      toast({ title: t("domains.teamCalendars.members.updated") });
      // Saved: the dialog closes, as the Delegation and Sharing dialogs do
      onSaved();
      onClose();
    } catch (err) {
      toast({ title: t("domains.teamCalendars.members.errorUpdate"), description: <ErrorDisplayer error={err} /> });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => { if (!v) void requestClose(); }}>
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("domains.teamCalendars.members.title")} — {teamCalendar.displayName || teamCalendar.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {isLoading && <div className="h-[40px] rounded-2 animate-pulse bg-gray-200" />}
          {error && <p className="text-red-500 text-sm">{t("common.errorPrefix", { message: error })}</p>}

          {members && (
            <div className="space-y-1">
              {existing.length === 0 && additions.length === 0 && (
                <p className="text-sm text-gray-500">{t("domains.teamCalendars.members.empty")}</p>
              )}
              {existing.map((member) => {
                const removed = removals.has(member.username);
                const currentRole = changes[member.username] ?? member.role;
                const changed = member.username in changes;
                return (
                  <div key={member.username} className="flex items-center gap-2 py-1">
                    <span className={`flex-1 text-sm truncate ${removed ? "line-through text-gray-400" : ""}`}>
                      {member.username}
                    </span>
                    <select
                      value={currentRole}
                      aria-label={t("domains.teamCalendars.members.roleOf", { email: member.username })}
                      disabled={removed || !canManage}
                      onChange={(e) => changeRole(member, e.target.value as TeamCalendarMemberRole)}
                      className={`px-2 py-1 border rounded-md text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500 disabled:opacity-50 ${changed ? "border-blue-400 text-blue-700" : ""}`}
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r} title={t(`domains.teamCalendars.members.roleHints.${r}`)}>{t(`domains.teamCalendars.members.roles.${r}`)}</option>
                      ))}
                    </select>
                    {canManage && (
                      <button
                        onClick={() => toggleRemoval(member.username)}
                        className="p-1.5 rounded-md hover:bg-gray-200 transition"
                        title={removed ? t("domains.teamCalendars.members.undoRemove") : t("domains.teamCalendars.members.remove")}
                        aria-label={removed
                          ? t("domains.teamCalendars.members.undoRemoveMember", { email: member.username })
                          : t("domains.teamCalendars.members.removeMember", { email: member.username })}
                      >
                        {removed
                          ? <Plus className="w-3.5 h-3.5 text-gray-500" />
                          : <Minus className="w-3.5 h-3.5 text-red-600" />}
                      </button>
                    )}
                  </div>
                );
              })}
              {additions.map((addition, index) => (
                <div key={`add-${addition.username}-${index}`} className="flex items-center gap-2 py-1">
                  <span className="flex-1 text-sm truncate text-green-700">{addition.username}</span>
                  <span className="text-xs text-gray-500 w-28 text-right">
                    {t(`domains.teamCalendars.members.roles.${addition.role}`)}
                  </span>
                  <button
                    onClick={() => setAdditions((prev) => prev.filter((_, i) => i !== index))}
                    className="p-1.5 rounded-md hover:bg-gray-200 transition"
                    title={t("domains.teamCalendars.members.remove")}
                    aria-label={t("domains.teamCalendars.members.removeMember", { email: addition.username })}
                  >
                    <Minus className="w-3.5 h-3.5 text-red-600" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add row */}
          {canManage && (
            <div className="border-t pt-3 space-y-2">
              {/* flex-wrap and min-w-0: on a phone the select and the + button move under the
                  address instead of being pushed past the dialog's right edge. */}
              <div className="flex flex-wrap gap-2">
                <UserSuggestInput
                  value={newUser}
                  onValueChange={setNewUser}
                  domain={domain}
                  onKeyDown={(e) => e.key === "Enter" && handleStageAdd()}
                  placeholder={t("domains.teamCalendars.members.placeholder", { domain })}
                  aria-label={t("domains.teamCalendars.members.email")}
                  className="w-full px-3 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500" wrapperClassName="flex-1 basis-48 min-w-0"
                />
                <select
                  value={newRole}
                  aria-label={t("domains.teamCalendars.members.role")}
                  aria-describedby={roleHintId}
                  onChange={(e) => setNewRole(e.target.value as TeamCalendarMemberRole)}
                  className="max-w-full px-2 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r} title={t(`domains.teamCalendars.members.roleHints.${r}`)}>{t(`domains.teamCalendars.members.roles.${r}`)}</option>
                  ))}
                </select>
                <Button size="sm" onClick={handleStageAdd} disabled={!canAdd} aria-label={t("domains.teamCalendars.members.add")}>
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              {/* What the role picked lets the member do */}
              <p id={roleHintId} className="text-xs text-muted-foreground">{t(`domains.teamCalendars.members.roleHints.${newRole}`)}</p>
              <NewMemberStatus username={trimmedUser} status={status} otherDomain={otherDomain} duplicate={isDuplicate} domain={domain} />
              <StagedChangesNotice count={stagedCount} blocking={blocking} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => void requestClose()}>
              {t("common.cancel")}
            </Button>
            {canManage && (
              <Button size="sm" onClick={handleApply} disabled={saving || blocking || (!hasChanges && pending.length === 0)}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
                {t("domains.teamCalendars.members.apply")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// What the typed address is: a user of another domain is refused by the side service
function NewMemberStatus({ username, status, otherDomain, duplicate, domain }: {
  username: string;
  status: UserExistsStatus;
  otherDomain: boolean;
  duplicate: boolean;
  domain: string;
}) {
  const { t } = useTranslation();
  const message = (): { text: string; className: string } | null => {
    if (!username) return null;
    if (status === "invalid") return { text: t("common.invalidUsername"), className: "text-red-600" };
    if (otherDomain) return { text: t("domains.teamCalendars.members.otherDomain", { domain }), className: "text-red-600" };
    if (status === "checking") return { text: t("common.checking"), className: "text-gray-400" };
    if (status === "not_found") return { text: t("common.userNotFound"), className: "text-orange-500" };
    if (status !== "exists") return null;
    return duplicate
      ? { text: t("domains.teamCalendars.members.alreadyMember"), className: "text-orange-500" }
      : { text: t("common.userExists"), className: "text-green-600" };
  };
  const shown = message();
  return (
    <div className="min-h-4">
      {shown && <span className={`text-xs ${shown.className}`}>{shown.text}</span>}
    </div>
  );
}
