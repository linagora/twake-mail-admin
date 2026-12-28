import { apiClient } from "@/lib/apiClient";
import { isMissingRoute } from "@/lib/missing-route";
import { RunTaskResponse } from "@/modules/common-tasks/types";
import { GetDomainsResponseType, GetDomainAliasesResponseType, GetTeamMailboxesResponseType, GetTeamMailboxMembersResponseType, GetTeamMailboxFoldersResponseType, TeamMailboxQuota, TeamMailboxSpace, TeamMailboxSpaceBinding, DomainQuota, DomainQuotaValues, GetDomainContactsResponseType, DomainContact, Resource, DomainSettings, DomainSettingsValues, UserSearchMode, TeamCalendar, TeamCalendarMember, TeamCalendarShareUpdate, DkimConfiguration, DkimConfigurationRequest, GetTeamAddressBooksResponseType, TeamAddressBook, TeamAddressBookProperties } from "./types";
import { RateLimits } from "@/components/custom/rate-limits";
import { CollectionCount } from "@/components/custom/dav-collection-actions";
import { AddressBookShareEntry, DeletedMessage, RestoreDeletedMessagesRequest } from "@/modules/users/types";

export const getDomainUsers = async (domain: string): Promise<string[]> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/users`);
};

export const getDomains = async (): Promise<GetDomainsResponseType> => {
  const response = await apiClient.get<any, GetDomainsResponseType>("/domains");
  return response;
};

export const createDomain = async (domain: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}`);
};

export const deleteDomain = async (domain: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}`);
};

export const getDomainAliases = async (domain: string): Promise<GetDomainAliasesResponseType> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/aliases`);
};

export const addDomainAlias = async (domain: string, source: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/aliases/${encodeURIComponent(source)}`);
};

export const removeDomainAlias = async (domain: string, source: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/aliases/${encodeURIComponent(source)}`);
};

export const getDomainQuota = async (domain: string): Promise<DomainQuota> => {
  return apiClient.get(`/quota/domains/${encodeURIComponent(domain)}`);
};

export const updateDomainQuota = async (domain: string, quota: DomainQuotaValues): Promise<void> => {
  await apiClient.put(`/quota/domains/${encodeURIComponent(domain)}`, quota);
};

export const deleteDomainQuotaSize = async (domain: string): Promise<void> => {
  await apiClient.delete(`/quota/domains/${encodeURIComponent(domain)}/size`);
};

export const updateDomainQuotaSize = async (domain: string, size: number): Promise<void> => {
  await apiClient.put(`/quota/domains/${encodeURIComponent(domain)}/size`, size, { headers: { "Content-Type": "application/json" } });
};

export const updateDomainQuotaCount = async (domain: string, count: number): Promise<void> => {
  await apiClient.put(`/quota/domains/${encodeURIComponent(domain)}/count`, count, { headers: { "Content-Type": "application/json" } });
};

export const deleteDomainQuotaCount = async (domain: string): Promise<void> => {
  await apiClient.delete(`/quota/domains/${encodeURIComponent(domain)}/count`);
};

export const getTeamMailboxes = async (domain: string): Promise<GetTeamMailboxesResponseType> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes`);
};

export const createTeamMailbox = async (domain: string, name: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}`);
};

export const deleteTeamMailbox = async (domain: string, name: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}`);
};

export const renameTeamMailbox = async (domain: string, name: string, newName: string): Promise<void> => {
  await apiClient.post(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}/rename/${encodeURIComponent(newName)}`);
};

export const getTeamMailboxMembers = async (domain: string, mailbox: string): Promise<GetTeamMailboxMembersResponseType> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/members`);
};

export const addTeamMailboxMember = async (domain: string, mailbox: string, username: string, role: string = "member"): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/members/${encodeURIComponent(username)}?role=${encodeURIComponent(role)}`);
};

export const removeTeamMailboxMember = async (domain: string, mailbox: string, username: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/members/${encodeURIComponent(username)}`);
};

export const getTeamMailboxFolders = async (domain: string, mailbox: string): Promise<GetTeamMailboxFoldersResponseType> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes`);
};

export const createTeamMailboxFolder = async (domain: string, mailbox: string, folderName: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}`);
};

export const deleteTeamMailboxFolder = async (domain: string, mailbox: string, folderName: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}`);
};

export const getTeamMailboxFolderMessageCount = async (domain: string, mailbox: string, folderName: string): Promise<number> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/messageCount`);
};

export const getTeamMailboxFolderUnseenCount = async (domain: string, mailbox: string, folderName: string): Promise<number> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/unseenMessageCount`);
};

export const getTeamMailboxFolderSubaddressing = async (domain: string, mailbox: string, folderName: string): Promise<{ enabled: boolean }> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/subaddressing`);
};

export const setTeamMailboxFolderSubaddressing = async (domain: string, mailbox: string, folderName: string, enabled: boolean): Promise<void> => {
  await apiClient.put(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/subaddressing`,
    { enabled },
    { headers: { "Content-Type": "application/json" } }
  );
};

// "mail-reception": mail from any sender; "remote-mail-reception": mail from senders not authenticated on the SMTP server
export type MailReceptionKind = "mail-reception" | "remote-mail-reception";

export const MAIL_RECEPTION_UNAVAILABLE = "unavailable";

const mailReceptionPath = (domain: string, mailbox: string, kind: MailReceptionKind) =>
  `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/${kind}`;

// A WebAdmin predating the feature answers with the 404 of a missing route
export const getTeamMailboxMailReception = async (domain: string, mailbox: string, kind: MailReceptionKind): Promise<{ enabled: boolean } | typeof MAIL_RECEPTION_UNAVAILABLE> => {
  try {
    return await apiClient.get(mailReceptionPath(domain, mailbox, kind));
  } catch (err) {
    if (isMissingRoute(err)) return MAIL_RECEPTION_UNAVAILABLE;
    throw err;
  }
};

export const setTeamMailboxMailReception = async (domain: string, mailbox: string, kind: MailReceptionKind, enabled: boolean): Promise<void> => {
  await apiClient.put(mailReceptionPath(domain, mailbox, kind), { enabled }, { headers: { "Content-Type": "application/json" } });
};

export const getTeamMailboxFolderExtraAcl =async (domain: string, mailbox: string, folderName: string): Promise<Record<string, string>> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/extraAcl`);
};

export const setTeamMailboxFolderExtraAclEntry = async (domain: string, mailbox: string, folderName: string, username: string, rights: string): Promise<void> => {
  await apiClient.put(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/extraAcl/${encodeURIComponent(username)}`,
    rights,
    { headers: { "Content-Type": "text/plain" } }
  );
};

export const removeTeamMailboxFolderExtraAclEntry = async (domain: string, mailbox: string, folderName: string, username: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/extraAcl/${encodeURIComponent(username)}`);
};

export const clearTeamMailboxFolderExtraAcl = async (domain: string, mailbox: string, folderName: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/mailboxes/${encodeURIComponent(folderName)}/extraAcl`);
};

export const getTeamMailboxExtraSenders = async (domain: string, mailbox: string): Promise<string[]> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/extraSenders`);
};

export const addTeamMailboxExtraSender = async (domain: string, mailbox: string, username: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/extraSenders/${encodeURIComponent(username)}`);
};

export const removeTeamMailboxExtraSender = async (domain: string, mailbox: string, username: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/extraSenders/${encodeURIComponent(username)}`);
};

export const TWAKE_SPACE_UNAVAILABLE = "unavailable";

// A team mailbox bound to no space answers 404 with its own message; a server without the Twake
// Space extension, the 404 of a missing route
export const getTeamMailboxSpace = async (domain: string, mailbox: string): Promise<TeamMailboxSpace | null | typeof TWAKE_SPACE_UNAVAILABLE> => {
  try {
    return await apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/space`);
  } catch (err: any) {
    if (isMissingRoute(err)) return TWAKE_SPACE_UNAVAILABLE;
    if (err?.response?.status === 404) return null;
    throw err;
  }
};

// The route of the domain refuses deletedAt: binding to a deleted space is the operator's own route
const spaceBindingPath = (domain: string, mailbox: string, binding: TeamMailboxSpaceBinding): string =>
  binding.deletedAt !== undefined
    ? `/spaces/bindings/${encodeURIComponent(domain)}/${encodeURIComponent(mailbox)}`
    : `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/space`;

export const bindTeamMailboxSpace = async (domain: string, mailbox: string, binding: TeamMailboxSpaceBinding): Promise<void> => {
  await apiClient.put(
    spaceBindingPath(domain, mailbox, binding),
    binding,
    { headers: { "Content-Type": "application/json" } }
  );
};

export const getTeamMailboxQuota = async (domain: string, mailbox: string): Promise<TeamMailboxQuota> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/quota`);
};

export const updateTeamMailboxQuotaSize = async (domain: string, mailbox: string, size: number): Promise<void> => {
  await apiClient.put(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/quota/limit/size`,
    size,
    { headers: { "Content-Type": "application/json" } }
  );
};

export const deleteTeamMailboxQuotaSize = async (domain: string, mailbox: string): Promise<void> => {
  await apiClient.delete(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/quota/limit/size`
  );
};

export const updateTeamMailboxQuotaCount = async (domain: string, mailbox: string, count: number): Promise<void> => {
  await apiClient.put(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/quota/limit/count`,
    count,
    { headers: { "Content-Type": "application/json" } }
  );
};

export const deleteTeamMailboxQuotaCount = async (domain: string, mailbox: string): Promise<void> => {
  await apiClient.delete(
    `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(mailbox)}/quota/limit/count`
  );
};

export const deleteAllUsersData = async (domain: string): Promise<RunTaskResponse> => {
  return apiClient.post(`/domains/${encodeURIComponent(domain)}?action=deleteData`);
};

export const getDomainContacts = async (domain: string): Promise<GetDomainContactsResponseType> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/contacts`);
};

export const getDomainContact = async (domain: string, username: string): Promise<DomainContact> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/contacts/${encodeURIComponent(username)}`);
};

export const createDomainContact = async (
  domain: string,
  payload: { emailAddress: string; firstname?: string; surname?: string }
): Promise<{ id: string }> => {
  return apiClient.post(`/domains/${encodeURIComponent(domain)}/contacts`, payload);
};

export const updateDomainContact = async (
  domain: string,
  username: string,
  payload: { firstname?: string; surname?: string }
): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/contacts/${encodeURIComponent(username)}`, payload);
};

export const deleteDomainContact = async (domain: string, username: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/contacts/${encodeURIComponent(username)}`);
};

export const getDomainRateLimits = async (domain: string): Promise<RateLimits> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/ratelimits`);
};

export const updateDomainRateLimits = async (domain: string, limits: Partial<RateLimits>): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/ratelimits`, limits, {
    headers: { "Content-Type": "application/json" },
  });
};

export const searchTeamMailboxDeletedMessages = async (
  domain: string,
  mailbox: string,
  body: RestoreDeletedMessagesRequest
): Promise<DeletedMessage[]> => {
  const address = encodeURIComponent(`${mailbox}@${domain}`);
  return apiClient.post(`/deletedMessages/users/${address}/messages?force=true`, body);
};

export const restoreTeamMailboxDeletedMessages = async (
  domain: string,
  mailbox: string
): Promise<RunTaskResponse> => {
  const address = encodeURIComponent(`${mailbox}@${domain}`);
  // Restores every deleted message: WebAdmin takes no criteria and answers 400 to any body, even {} or null
  return apiClient.post(`/deletedMessages/teamMailbox/${address}?action=restore`);
};

// ---------------------------------------------------------------------------
// Signature templates
// ---------------------------------------------------------------------------

export interface SignatureTemplate {
  language: string;
  textSignature: string;
  htmlSignature: string;
}

// A domain without signature templates answers 404: read it as an empty list. A server without
// the signature template routes answers a route-missing 404: thrown, for the caller to say so.
export const getDomainSignatureTemplates = async (domain: string): Promise<SignatureTemplate[]> => {
  try {
    const response: { signatures: SignatureTemplate[] } = await apiClient.get(
      `/domains/${encodeURIComponent(domain)}/signature-templates`
    );
    return response.signatures ?? [];
  } catch (err: any) {
    if (err?.response?.status === 404 && !isMissingRoute(err)) return [];
    throw err;
  }
};

export const updateDomainSignatureTemplates = async (domain: string, signatures: SignatureTemplate[]): Promise<void> => {
  await apiClient.put(
    `/domains/${encodeURIComponent(domain)}/signature-templates`,
    { signatures },
    { headers: { "Content-Type": "application/json" } }
  );
};

export const deleteDomainSignatureTemplates = async (domain: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/signature-templates`);
};

export interface ApplySignatureTemplatesResult {
  applied: number;
  skipped: number;
  error: number;
}

export const applyDomainSignatureTemplates = async (domain: string): Promise<ApplySignatureTemplatesResult> => {
  return apiClient.post(
    `/domains/${encodeURIComponent(domain)}/signature-templates?action=apply`
  );
};

// ---------------------------------------------------------------------------
// DKIM
// ---------------------------------------------------------------------------

const dkimPath = (domain: string) => `/domains/${encodeURIComponent(domain)}/dkim`;

// What WebAdmin answers for an unknown domain: any other 404 of the route means "no DKIM configuration"
const UNKNOWN_DOMAIN_MESSAGE = /^Domain '.*' does not exist$/;

const isUnknownDomain = (err: any): boolean =>
  err?.response?.status === 404 && UNKNOWN_DOMAIN_MESSAGE.test(err?.response?.data?.message ?? "");

// null when the domain has no DKIM configuration. A server without the DKIM routes answers a
// route-missing 404, and an unknown domain its own 404: both thrown, for the caller to say so.
export const getDomainDkim = async (domain: string): Promise<DkimConfiguration | null> => {
  try {
    return await apiClient.get(dkimPath(domain));
  } catch (err: any) {
    if (err?.response?.status === 404 && !isMissingRoute(err) && !isUnknownDomain(err)) return null;
    throw err;
  }
};

// Without a private key, the server generates a new 2048-bit RSA key
export const storeDomainDkim = async (domain: string, request: DkimConfigurationRequest): Promise<void> => {
  await apiClient.put(dkimPath(domain), request, { headers: { "Content-Type": "application/json" } });
};

export const deleteDomainDkim = async (domain: string): Promise<void> => {
  await apiClient.delete(dkimPath(domain));
};

// ---------------------------------------------------------------------------
// Domain settings (calendar)
// ---------------------------------------------------------------------------

export const getDomainSettings = async (domain: string): Promise<DomainSettings> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/settings`);
};

export const updateDomainSettings = async (domain: string, settings: DomainSettingsValues): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/settings`, settings, {
    headers: { "Content-Type": "application/json" },
  });
};

// Sends the user search mode alone: the side service applies its access rule on the
// Domain members address book again (null: the configured fallback mode)
export const reapplyUserSearchMode = async (domain: string, userSearchMode: UserSearchMode | null): Promise<void> => {
  await apiClient.patch(`/domains/${encodeURIComponent(domain)}/settings`, { userSearchMode }, {
    headers: { "Content-Type": "application/json" },
  });
};

// ---------------------------------------------------------------------------
// Calendar-specific domain functions
// ---------------------------------------------------------------------------

export const getDomainAdmins = async (domain: string): Promise<string[]> => {
  return apiClient.get(`/domains/${encodeURIComponent(domain)}/admins`);
};

export const addDomainAdmin = async (domain: string, username: string): Promise<void> => {
  await apiClient.put(`/domains/${encodeURIComponent(domain)}/admins/${encodeURIComponent(username)}`);
};

export const removeDomainAdmin = async (domain: string, username: string): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/admins/${encodeURIComponent(username)}`);
};

export const republishDomainContacts = async (
  domain: string,
  params: { contactsPerSecond?: string; scope?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "republish" });
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  return apiClient.post(`/domains/${encodeURIComponent(domain)}/contacts?${query.toString()}`);
};

// The owned address books of the domain, of its users and of its teams
export const reindexDomainContactAutocomplete = async (domain: string): Promise<RunTaskResponse> =>
  apiClient.post(`/domains/${encodeURIComponent(domain)}/contacts/autocomplete?task=reindex`);

export const syncDomainMembers = async (domain: string): Promise<RunTaskResponse> => {
  return apiClient.post(`/addressbook/domain-members/${encodeURIComponent(domain)}?task=sync`);
};

// "dab" holds the extra contacts every member of the domain sees, "domain-members"
// the contacts of the members themselves (often extracted from LDAP).
export type DomainAddressBookId = "dab" | "domain-members";

export const getDomainAddressBookContactCount = async (
  domain: string,
  addressBookId: DomainAddressBookId
): Promise<CollectionCount> => {
  return apiClient.get<any, CollectionCount>(
    `/domains/${encodeURIComponent(domain)}/addressbooks/${addressBookId}/contactCount`
  );
};

const CONTENT_TYPE_VCARD = "text/vcard";

// The whole address book as a single vCard document, empty when it holds no contact.
export const exportDomainAddressBook = async (
  domain: string,
  addressBookId: DomainAddressBookId
): Promise<Blob> => {
  return apiClient.post<any, Blob>(
    `/domains/${encodeURIComponent(domain)}/addressbooks/${addressBookId}?action=export`,
    undefined,
    { headers: { Accept: CONTENT_TYPE_VCARD }, responseType: "blob" }
  );
};

// Schedules an asynchronous task importing vCards into the address book. Only "dab"
// accepts imports: "domain-members" is fed by the LDAP synchronization.
// Returns the id of the task to monitor.
export const importDomainAddressBook = async (
  domain: string,
  addressBookId: DomainAddressBookId,
  vcards: string
): Promise<RunTaskResponse> => {
  return apiClient.post(
    `/domains/${encodeURIComponent(domain)}/addressbooks/${addressBookId}?action=import`,
    vcards,
    { headers: { "Content-Type": CONTENT_TYPE_VCARD } }
  );
};

// Schedules an asynchronous task deleting the contacts of the address book, or only
// those having a mail address within sourceDomain when set. Only "dab" can be cleared:
// "domain-members" is fed by the LDAP synchronization. Returns the id of the task to monitor.
export const clearDomainAddressBook = async (
  domain: string,
  addressBookId: DomainAddressBookId,
  sourceDomain?: string
): Promise<RunTaskResponse> => {
  const query = sourceDomain ? `?${new URLSearchParams({ sourceDomain }).toString()}` : "";
  return apiClient.delete(
    `/domains/${encodeURIComponent(domain)}/addressbooks/${addressBookId}/contacts${query}`
  );
};

// Schedules an asynchronous task copying the users of sourceDomain into the address book
// as contacts. Users come from the users repository, or from the LDAP when an RFC 4515
// ldapFilter is set. Copying again updates the existing contacts and never deletes any.
// Only "dab" accepts copies: "domain-members" is fed by the LDAP synchronization.
// Returns the id of the task to monitor.
export const copyIntoDomainAddressBook = async (
  domain: string,
  addressBookId: DomainAddressBookId,
  sourceDomain: string,
  ldapFilter?: string
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "copyFrom", sourceDomain });
  if (ldapFilter) query.set("ldapFilter", ldapFilter);
  return apiClient.post(
    `/domains/${encodeURIComponent(domain)}/addressbooks/${addressBookId}?${query.toString()}`
  );
};

export const provisionDomainTemplates = async (
  domain: string,
  params: { from: string; folderName?: string; overwriteExisting?: boolean; prune?: boolean; usersPerSecond?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "provision", from: params.from });
  if (params.folderName) query.set("folderName", params.folderName);
  if (params.overwriteExisting) query.set("overwriteExisting", "true");
  if (params.prune) query.set("prune", "true");
  if (params.usersPerSecond) query.set("usersPerSecond", params.usersPerSecond);
  return apiClient.post(
    `/domains/${encodeURIComponent(domain)}/templates?${query.toString()}`
  );
};

// ---------------------------------------------------------------------------
// Resource API — domain-scoped routes with fallback to legacy routes
//
// The version is learnt from the first call that tells it, then kept for the page session so
// that we only pay the fallback cost once. Only a route-missing 404 means the domain-scoped API
// does not exist: any other failure (an unknown resource or domain, a refused payload) comes from
// that API and is thrown, without learning anything.
// ---------------------------------------------------------------------------

// null = not yet learnt | 'new' = use domain-scoped API | 'old' = use legacy API
let resourceApiVersion: 'new' | 'old' | null = null;

async function withResourceApiFallback<T>(
  newApiFn: () => Promise<T>,
  oldApiFn: () => Promise<T>,
): Promise<T> {
  // Version already determined for this session — call directly, no fallback.
  if (resourceApiVersion === 'new') return newApiFn();
  if (resourceApiVersion === 'old') return oldApiFn();

  // Not learnt yet: try the domain-scoped API.
  try {
    const result = await newApiFn();
    resourceApiVersion = 'new';
    return result;
  } catch (err: unknown) {
    if (!isMissingRoute(err)) throw err;
    resourceApiVersion = 'old';
    return oldApiFn();
  }
}

export const getResources = async (domain: string): Promise<Resource[]> =>
  withResourceApiFallback(
    () => apiClient.get(`/domains/${encodeURIComponent(domain)}/resources`),
    () => apiClient.get(`/resources?domain=${encodeURIComponent(domain)}`),
  );

export const getResource = async (domain: string, id: string): Promise<Resource> =>
  withResourceApiFallback(
    () => apiClient.get(`/domains/${encodeURIComponent(domain)}/resources/${encodeURIComponent(id)}`),
    () => apiClient.get(`/resources/${encodeURIComponent(id)}`),
  );

export const createResource = async (payload: {
  name: string;
  description: string;
  icon: string;
  domain: string;
  creator: string;
  administrators: { email: string }[];
}): Promise<void> => {
  const { domain, ...bodyWithoutDomain } = payload;
  return withResourceApiFallback(
    () => apiClient.post(`/domains/${encodeURIComponent(domain)}/resources`, bodyWithoutDomain),
    () => apiClient.post('/resources', payload),
  );
};

export const deleteResource = async (domain: string, id: string): Promise<void> =>
  withResourceApiFallback(
    () => apiClient.delete(`/domains/${encodeURIComponent(domain)}/resources/${encodeURIComponent(id)}`),
    () => apiClient.delete(`/resources/${encodeURIComponent(id)}`),
  );

export const updateResource = async (domain: string, id: string, payload: Partial<Resource>): Promise<void> =>
  withResourceApiFallback(
    () => apiClient.patch(`/domains/${encodeURIComponent(domain)}/resources/${encodeURIComponent(id)}`, payload),
    () => apiClient.patch(`/resources/${encodeURIComponent(id)}`, payload),
  );

export const repositionResourceWriteRights = async (domain: string): Promise<RunTaskResponse> =>
  withResourceApiFallback(
    () => apiClient.post(`/domains/${encodeURIComponent(domain)}/resources?task=repositionWriteRights`),
    () => apiClient.post(`/resources?task=repositionWriteRights`),
  );

// ---------------------------------------------------------------------------
// Team calendar API — domain-scoped routes (CALENDAR application only)
// ---------------------------------------------------------------------------

export const getTeamCalendars = async (domain: string): Promise<TeamCalendar[]> =>
  apiClient.get(`/domains/${encodeURIComponent(domain)}/team-calendars`);

export const getTeamCalendar = async (domain: string, id: string): Promise<TeamCalendar> =>
  apiClient.get(`/domains/${encodeURIComponent(domain)}/team-calendars/${encodeURIComponent(id)}`);

export const createTeamCalendar = async (
  domain: string,
  payload: { name: string; displayName: string },
): Promise<TeamCalendar> =>
  apiClient.post(`/domains/${encodeURIComponent(domain)}/team-calendars`, payload);

export const updateTeamCalendar = async (
  domain: string,
  id: string,
  payload: { displayName: string },
): Promise<void> =>
  apiClient.patch(`/domains/${encodeURIComponent(domain)}/team-calendars/${encodeURIComponent(id)}`, payload);

export const deleteTeamCalendar = async (domain: string, id: string): Promise<void> =>
  apiClient.delete(`/domains/${encodeURIComponent(domain)}/team-calendars/${encodeURIComponent(id)}`);

export const getTeamCalendarMembers = async (domain: string, id: string): Promise<TeamCalendarMember[]> =>
  apiClient.get(`/domains/${encodeURIComponent(domain)}/team-calendars/${encodeURIComponent(id)}/members`);

export const updateTeamCalendarMembers = async (
  domain: string,
  id: string,
  share: TeamCalendarShareUpdate,
): Promise<void> =>
  apiClient.post(`/domains/${encodeURIComponent(domain)}/team-calendars/${encodeURIComponent(id)}/members/invitee`, { share });

// ---------------------------------------------------------------------------
// Content of the calendars a domain owns (CALENDAR application only)
//
// Team calendars and resources are both plain DAV calendars that no user owns:
// they are counted, exported, imported and made public or private through
// routes that differ only by the collection segment naming them.
// ---------------------------------------------------------------------------

const CONTENT_TYPE_ICS = "text/calendar";

const domainCalendar = (domain: string, collection: string, id: string): string =>
  `/domains/${encodeURIComponent(domain)}/${collection}/${encodeURIComponent(id)}`;

// Number of calendar objects (.ics) held by the calendar.
const countDomainCalendar = (collection: string) =>
  (domain: string, id: string): Promise<CollectionCount> =>
    apiClient.get<any, CollectionCount>(`${domainCalendar(domain, collection, id)}/eventCount`);

// The whole calendar as a single ICS document.
const exportDomainCalendar = (collection: string) =>
  (domain: string, id: string): Promise<Blob> =>
    apiClient.post<any, Blob>(
      `${domainCalendar(domain, collection, id)}?action=export`,
      undefined,
      { headers: { Accept: CONTENT_TYPE_ICS }, responseType: "blob" },
    );

// Schedules an asynchronous task importing the events of an ICS document into
// the calendar. Returns the id of the task to monitor.
const importDomainCalendar = (collection: string) =>
  (domain: string, id: string, ics: string): Promise<RunTaskResponse> =>
    apiClient.post<any, RunTaskResponse>(
      `${domainCalendar(domain, collection, id)}?action=import`,
      ics,
      { headers: { "Content-Type": CONTENT_TYPE_ICS } },
    );

// Changes the public visibility of the calendar: "{DAV:}read" lets anyone
// authenticated read it, "" makes it private again.
const setDomainCalendarPublicRight = (collection: string) =>
  (domain: string, id: string, publicRight: string): Promise<void> =>
    apiClient.post(`${domainCalendar(domain, collection, id)}/publicRight`, { public_right: publicRight });

export const getTeamCalendarEventCount = countDomainCalendar("team-calendars");
export const exportTeamCalendar = exportDomainCalendar("team-calendars");
export const importTeamCalendar = importDomainCalendar("team-calendars");
export const setTeamCalendarPublicRight = setDomainCalendarPublicRight("team-calendars");

export const getResourceEventCount = countDomainCalendar("resources");
export const exportResource = exportDomainCalendar("resources");
export const importResource = importDomainCalendar("resources");
export const setResourcePublicRight = setDomainCalendarPublicRight("resources");

// ---------------------------------------------------------------------------
// Team address books — domain-scoped routes (CALENDAR application only)
//
// A team address book belongs to a domain, not to a user. The listing and the
// book itself carry the Sabre representation (name, description, ACL), as the
// address books of a user do.
// ---------------------------------------------------------------------------

const teamAddressBooks = (domain: string): string =>
  `/domains/${encodeURIComponent(domain)}/team-addressbooks`;

const teamAddressBook = (domain: string, id: string): string =>
  `${teamAddressBooks(domain)}/${encodeURIComponent(id)}`;

export const getTeamAddressBooks = async (domain: string): Promise<GetTeamAddressBooksResponseType> =>
  apiClient.get(teamAddressBooks(domain));

export const getTeamAddressBook = async (domain: string, id: string): Promise<TeamAddressBook> =>
  apiClient.get(teamAddressBook(domain, id));

// Never sends an id: the server generates it, and refuses one. Each call creates a new book.
export const createTeamAddressBook = async (
  domain: string,
  payload: TeamAddressBookProperties,
): Promise<{ id: string }> =>
  apiClient.post(teamAddressBooks(domain), payload);

// An omitted property is left unchanged.
export const updateTeamAddressBook = async (
  domain: string,
  id: string,
  payload: Partial<TeamAddressBookProperties>,
): Promise<void> =>
  apiClient.patch(teamAddressBook(domain, id), payload);

// Also deletes its contacts and every delegated or subscribed copy. Idempotent.
export const deleteTeamAddressBook = async (domain: string, id: string): Promise<void> =>
  apiClient.delete(teamAddressBook(domain, id));

export const getTeamAddressBookContactCount = async (domain: string, id: string): Promise<CollectionCount> =>
  apiClient.get<any, CollectionCount>(`${teamAddressBook(domain, id)}/contactCount`);

// The whole address book as a single vCard document, empty when it holds no contact.
export const exportTeamAddressBook = async (domain: string, id: string): Promise<Blob> =>
  apiClient.post<any, Blob>(
    `${teamAddressBook(domain, id)}?action=export`,
    undefined,
    { headers: { Accept: CONTENT_TYPE_VCARD }, responseType: "blob" },
  );

// Schedules a `domain-addressbook-import` task: a contact whose UID exists is overwritten.
export const importTeamAddressBook = async (domain: string, id: string, vcards: string): Promise<RunTaskResponse> =>
  apiClient.post(
    `${teamAddressBook(domain, id)}?action=import`,
    vcards,
    { headers: { "Content-Type": CONTENT_TYPE_VCARD } },
  );

// "{DAV:}read" publishes the book to the authenticated users of its domain, "" unpublishes it.
export const setTeamAddressBookPublicRight = async (domain: string, id: string, publicRight: string): Promise<void> =>
  apiClient.post(`${teamAddressBook(domain, id)}/publicRight`, { public_right: publicRight });

// Incremental: the members left out are unchanged. Delegations are accepted automatically.
export const updateTeamAddressBookMembers = async (
  domain: string,
  id: string,
  sharees: AddressBookShareEntry[],
): Promise<void> =>
  apiClient.post(`${teamAddressBook(domain, id)}/invitee`, { "dav:share-resource": { "dav:sharee": sharees } });
