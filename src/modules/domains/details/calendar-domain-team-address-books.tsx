import { useCallback, useId, useMemo, useState } from "react";
import { Contact, Eye, EyeOff, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useSearchPagination } from "@/hooks/use-search-pagination";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import { ListSearchPagination } from "@/components/custom/list-search-pagination";
import { CollectionCountBadge, ExportCollectionButton, ImportCollectionButton } from "@/components/custom/dav-collection-actions";
import { SectionToggle, useSectionFact, useSectionOpen } from "@/components/custom/collapsible-section";
import ErrorDisplayer from "@/components/custom/error-displayer";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import HintTooltip from "@/components/custom/hint-tooltip";
import SharedWithChip from "@/components/custom/shared-with-chip";
import { useDomain } from "@/modules/domain-admin/domain-context";
import { getRegisteredUsers } from "@/modules/registered-users/api-client";
import { useRegisteredUsersPermissions } from "@/modules/registered-users/permissions";
import { RegisteredUser } from "@/modules/registered-users/types";
import { CurrentSharee, currentSharees, userEmailsById } from "@/modules/users/details/address-book-sharees";
import { isPublicAddressBook } from "@/modules/users/details/address-book-visibility";
import {
  createTeamAddressBook,
  deleteTeamAddressBook,
  exportTeamAddressBook,
  getTeamAddressBookContactCount,
  getTeamAddressBooks,
  importTeamAddressBook,
  updateTeamAddressBook,
} from "../api-client";
import { GetTeamAddressBooksResponseType, TeamAddressBook } from "../types";
import {
  EMPTY_FORM,
  TeamAddressBookForm,
  changedProperties,
  creationPayload,
  exportFileName,
  formOf,
  holdsNoContact,
  teamAddressBookId,
  teamAddressBookName,
} from "./team-address-book";
import TeamAddressBookMembers from "./team-address-book-members";
import TeamAddressBookVisibility from "./team-address-book-visibility";

const LABELS = "domains.teamAddressBooks";

// No user owns a team address book: every user principal of its ACL is a member.
const NO_OWNER = "";

interface Permissions {
  create: boolean;
  edit: boolean;
  remove: boolean;
  count: boolean;
  export: boolean;
  import: boolean;
  publicRight: boolean;
  members: boolean;
}

function usePermissions(): Permissions & { view: boolean } {
  return {
    view: useIsAllowed("GET", "/domains/{domain}/team-addressbooks"),
    create: useIsAllowed("POST", "/domains/{domain}/team-addressbooks"),
    edit: useIsAllowed("PATCH", "/domains/{domain}/team-addressbooks/{addressBookId}"),
    remove: useIsAllowed("DELETE", "/domains/{domain}/team-addressbooks/{addressBookId}"),
    count: useIsAllowed("GET", "/domains/{domain}/team-addressbooks/{addressBookId}/contactCount"),
    export: useIsAllowed("POST", "/domains/{domain}/team-addressbooks/{addressBookId}?action=export"),
    import: useIsAllowed("POST", "/domains/{domain}/team-addressbooks/{addressBookId}?action=import"),
    publicRight: useIsAllowed("POST", "/domains/{domain}/team-addressbooks/{addressBookId}/publicRight"),
    members: useIsAllowed("POST", "/domains/{domain}/team-addressbooks/{addressBookId}/invitee"),
  };
}

// Registered users tell the e-mail of the members, which the ACL lists by technical user id. Read
// through the route of the mode, as the permission asks: domain-scoped for a domain administrator.
function useUserEmails(enabled: boolean): Record<string, string> {
  const { read } = useRegisteredUsersPermissions();
  const adminDomain = useDomain() || undefined;
  const fetchUsers = useCallback(() => getRegisteredUsers(adminDomain), [adminDomain]);
  const { data } = useFetchData<RegisteredUser[]>(enabled && read ? fetchUsers : null);
  return useMemo(() => userEmailsById(data), [data]);
}

const searchable = (addressBook: TeamAddressBook) => [teamAddressBookName(addressBook), addressBook["carddav:description"]];

interface Props {
  domain: string;
  defaultOpen?: boolean;
}

/**
 * The address books a domain owns, next to its team calendars: created, renamed, deleted,
 * exported, imported, published and shared with members of the domain by its administrators.
 */
export default function CalendarDomainTeamAddressBooks({ domain, defaultOpen = false }: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { toast } = useToast();
  const confirm = useConfirm();
  const { view: canView, ...permissions } = usePermissions();

  const fetchAddressBooks = useCallback(() => getTeamAddressBooks(domain), [domain]);
  const { data, isLoading, error, refresh } = useFetchData<GetTeamAddressBooksResponseType>(canView ? fetchAddressBooks : null);
  const userEmails = useUserEmails(canView);

  const [open, setOpen, openContentId] = useSectionOpen("team-address-books", defaultOpen);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<TeamAddressBookForm>(EMPTY_FORM);
  const [editing, setEditing] = useState<TeamAddressBook | null>(null);
  const [editForm, setEditForm] = useState<TeamAddressBookForm>(EMPTY_FORM);
  const [visibilityOf, setVisibilityOf] = useState<TeamAddressBook | null>(null);
  const [membersOf, setMembersOf] = useState<TeamAddressBook | null>(null);

  const sorted = useMemo(
    () => [...(data?._embedded?.["dav:addressbook"] ?? [])]
      .sort((a, b) => teamAddressBookName(a).localeCompare(teamAddressBookName(b))),
    [data],
  );
  const { search, setSearch, filtered, paginated, page, totalPages, offset, goToPage } = useSearchPagination(sorted, searchable);
  // For the summary of the page
  useSectionFact("team-address-books", data ? sorted.length : undefined);

  if (!canView) return null;

  const membersOfBook = (addressBook: TeamAddressBook): CurrentSharee[] => currentSharees(addressBook, NO_OWNER, userEmails);

  // Throws on a refusal: the dialog shows it and keeps the typed values. Never retried, since
  // posting the same properties twice creates two books; the dialog disables Create meanwhile.
  const handleCreate = async () => {
    await createTeamAddressBook(domain, creationPayload(createForm));
    toast({ title: t(`${LABELS}.created`) });
    await refresh();
  };

  const openEdit = (addressBook: TeamAddressBook) => {
    setEditing(addressBook);
    setEditForm(formOf(addressBook));
  };

  const handleUpdate = async () => {
    if (!editing) return;
    const changes = changedProperties(editing, editForm);
    if (Object.keys(changes).length === 0) return;
    await updateTeamAddressBook(domain, teamAddressBookId(editing), changes);
    toast({ title: t(`${LABELS}.updated`) });
    await refresh();
  };

  const handleDelete = async (addressBook: TeamAddressBook) => {
    const confirmed = await confirm({
      header: t(`${LABELS}.deleteTitle`),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: t(`${LABELS}.deleteConfirm`, { name: teamAddressBookName(addressBook) }),
    });
    if (!confirmed) return;
    try {
      await deleteTeamAddressBook(domain, teamAddressBookId(addressBook));
      toast({ title: t(`${LABELS}.deleted`) });
      await refresh();
    } catch (err) {
      toast({ title: t(`${LABELS}.errorDelete`), description: <ErrorDisplayer error={err} /> });
    }
  };

  const closeAndRefresh = (close: () => void) => async () => {
    close();
    await refresh();
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t(`${LABELS}.title`)}
          {data && <span className="text-sm font-normal text-gray-500">({sorted.length})</span>}
        </SectionToggle>
        {permissions.create && (
          <button
            onClick={() => { setOpen(true); setCreateForm(EMPTY_FORM); setShowCreate(true); }}
            className="p-1 rounded-md hover:bg-gray-200 transition"
            title={t(`${LABELS}.addTooltip`)}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div id={openContentId} className="mt-2">
          {isLoading && <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}

          {data && (
            <div>
              <ListSearchPagination
                search={search}
                onSearch={setSearch}
                placeholder={t(`${LABELS}.searchPlaceholder`)}
                page={page}
                totalPages={totalPages}
                total={filtered.length}
                goToPage={goToPage}
              />
              {paginated.map((addressBook, index) => (
                <TeamAddressBookRow
                  key={teamAddressBookId(addressBook)}
                  domain={domain}
                  position={offset + index + 1}
                  addressBook={addressBook}
                  members={membersOfBook(addressBook)}
                  permissions={permissions}
                  onEdit={openEdit}
                  onDelete={(addressBook) => void handleDelete(addressBook)}
                  onVisibility={setVisibilityOf}
                  onMembers={setMembersOf}
                />
              ))}
              {sorted.length === 0 && <p className="mt-2 text-sm text-gray-500">{t(`${LABELS}.empty`)}</p>}
              {sorted.length > 0 && filtered.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("common.noSearchResults")}</p>
              )}
            </div>
          )}
        </div>
      )}

      <FormDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title={t(`${LABELS}.newTitle`)}
        submitLabel={t("common.create")}
        submitDisabled={!createForm.name.trim()}
        onSubmit={handleCreate}
      >
        <TeamAddressBookFields idPrefix={`${idPrefix}-create`} form={createForm} onChange={setCreateForm} />
      </FormDialog>

      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`${t(`${LABELS}.editTitle`)} — ${editing ? teamAddressBookName(editing) : ""}`}
        submitLabel={t("common.save")}
        submitDisabled={!editForm.name.trim() || (editing !== null && Object.keys(changedProperties(editing, editForm)).length === 0)}
        onSubmit={handleUpdate}
      >
        <TeamAddressBookFields idPrefix={`${idPrefix}-edit`} form={editForm} onChange={setEditForm} />
      </FormDialog>

      {visibilityOf && (
        <TeamAddressBookVisibility
          domain={domain}
          addressBook={visibilityOf}
          onSaved={closeAndRefresh(() => setVisibilityOf(null))}
          onClose={() => setVisibilityOf(null)}
        />
      )}

      {membersOf && (
        <TeamAddressBookMembers
          domain={domain}
          addressBook={membersOf}
          members={membersOfBook(membersOf)}
          canManage={permissions.members}
          onSaved={closeAndRefresh(() => setMembersOf(null))}
          onClose={() => setMembersOf(null)}
        />
      )}
    </div>
  );
}

function TeamAddressBookFields({ idPrefix, form, onChange }: {
  idPrefix: string;
  form: TeamAddressBookForm;
  onChange: (form: TeamAddressBookForm) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-name`} className="text-sm font-medium">
          {t(`${LABELS}.nameLabel`)} <span className="text-red-500">*</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          autoFocus
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.target.value })}
          placeholder={t(`${LABELS}.namePlaceholder`)}
          className={FIELD_CLASS}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-description`} className="text-sm font-medium">{t(`${LABELS}.descriptionLabel`)}</label>
        <input
          id={`${idPrefix}-description`}
          type="text"
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          className={FIELD_CLASS}
        />
      </div>
    </>
  );
}

interface RowActions {
  onEdit: (addressBook: TeamAddressBook) => void;
  onDelete: (addressBook: TeamAddressBook) => void;
  onVisibility: (addressBook: TeamAddressBook) => void;
  onMembers: (addressBook: TeamAddressBook) => void;
}

interface RowContext {
  domain: string;
  addressBook: TeamAddressBook;
  permissions: Permissions;
}

function TeamAddressBookRow({ domain, position, addressBook, members, permissions, ...actions }: RowContext & RowActions & {
  position: number;
  members: CurrentSharee[];
}) {
  // Bumped once an import task is over: a new key re-reads the contact counter.
  const [countKey, setCountKey] = useState(0);

  return (
    <div className="p-4 bg-gray-50 rounded-2 my-2 flex flex-wrap justify-between items-center gap-2 transition-colors hover:bg-gray-100">
      <TeamAddressBookSummary
        domain={domain}
        position={position}
        addressBook={addressBook}
        members={members}
        permissions={permissions}
        countKey={countKey}
        onMembers={actions.onMembers}
      />
      <TeamAddressBookActions
        domain={domain}
        addressBook={addressBook}
        permissions={permissions}
        onImported={() => setCountKey((key) => key + 1)}
        {...actions}
      />
    </div>
  );
}

function TeamAddressBookSummary({ domain, position, addressBook, members, permissions, countKey, onMembers }: RowContext & {
  position: number;
  members: CurrentSharee[];
  countKey: number;
  onMembers: (addressBook: TeamAddressBook) => void;
}) {
  const { t } = useTranslation();
  const isPublic = isPublicAddressBook(addressBook);
  const openMembers = permissions.members ? () => onMembers(addressBook) : undefined;

  return (
    // Wide enough to stay readable: on a phone the actions wrap under the name instead of squeezing it
    <div className="flex-1 min-w-48">
      <h4 className="text-sm font-medium leading-snug break-words flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="text-gray-500">{position}/</span>{" "}
        <span>{teamAddressBookName(addressBook)}</span>{" "}
        <HintTooltip hint={t(`${LABELS}.badgeHint`)} className="px-1.5 py-0.5 rounded-sm bg-gray-100 text-xs font-normal text-gray-600">
          {t(`${LABELS}.badge`)}
        </HintTooltip>{" "}
        <span className={`text-xs font-normal ${isPublic ? "text-green-700" : "text-gray-500"}`}>
          {t(isPublic ? `${LABELS}.public` : `${LABELS}.private`)}
        </span>
        {permissions.count && (
          <>{" "}<CollectionCountBadge
            key={countKey}
            owner={domain}
            collectionId={teamAddressBookId(addressBook)}
            count={getTeamAddressBookContactCount}
            icon={Contact}
            title={t(`${LABELS}.contactCount`)}
          /></>
        )}
        {members.length > 0 && (
          <>{" "}<SharedWithChip
            sharees={members.map((member) => ({
              label: member.label,
              right: member.right ? t(`${LABELS}.members.rights.${member.right}`) : "",
            }))}
            text={t(`${LABELS}.membersCount`, { count: members.length })}
            onOpen={openMembers}
          /></>
        )}
      </h4>
      {addressBook["carddav:description"] && (
        <p className="text-xs text-gray-500 [overflow-wrap:anywhere]">{addressBook["carddav:description"]}</p>
      )}
    </div>
  );
}

function TeamAddressBookActions({ domain, addressBook, permissions, onImported, onEdit, onDelete, onVisibility, onMembers }: RowContext & RowActions & {
  onImported: () => void;
}) {
  const { t } = useTranslation();
  const id = teamAddressBookId(addressBook);
  const isPublic = isPublicAddressBook(addressBook);

  return (
    <div className="flex items-center gap-1 shrink-0 ml-auto">
      {permissions.export && (
        <ExportCollectionButton
          owner={domain}
          collectionId={id}
          name={exportFileName(domain, addressBook)}
          extension="vcf"
          exportCollection={exportTeamAddressBook}
          title={t(`${LABELS}.exportTitle`)}
          errorTitle={t(`${LABELS}.errorExport`)}
        />
      )}
      {permissions.import && (
        <ImportCollectionButton
          owner={domain}
          collectionId={id}
          accept=".vcf,text/vcard"
          importCollection={importTeamAddressBook}
          title={t(`${LABELS}.importTitle`)}
          taskType="domain-addressbook-import"
          errorTitle={t(`${LABELS}.errorImport`)}
          isEmpty={holdsNoContact}
          emptyTitle={t(`${LABELS}.errorImportEmpty`)}
          onImported={onImported}
        />
      )}
      {permissions.members && (
        <button onClick={() => onMembers(addressBook)} className="p-2 rounded-md hover:bg-gray-200" title={t(`${LABELS}.members.tooltip`)}>
          <Users className="w-4 h-4 text-gray-600" />
        </button>
      )}
      {permissions.publicRight && (
        <button
          onClick={() => onVisibility(addressBook)}
          className="p-2 rounded-md hover:bg-gray-200"
          title={t(isPublic ? `${LABELS}.publicRight.publicTitle` : `${LABELS}.publicRight.privateTitle`)}
        >
          {isPublic ? <Eye className="w-4 h-4 text-green-600" /> : <EyeOff className="w-4 h-4 text-gray-400" />}
        </button>
      )}
      {permissions.edit && (
        <button onClick={() => onEdit(addressBook)} className="p-2 rounded-md hover:bg-gray-200" title={t(`${LABELS}.editTooltip`)}>
          <Pencil className="w-4 h-4 text-gray-600" />
        </button>
      )}
      {permissions.remove && (
        <button onClick={() => onDelete(addressBook)} className="p-2 rounded-md hover:bg-gray-200" title={t(`${LABELS}.deleteTooltip`)}>
          <Trash2 className="w-4 h-4 text-red-600" />
        </button>
      )}
    </div>
  );
}
