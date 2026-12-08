import { apiClient } from "@/lib/apiClient";
import { RunTaskResponse } from "@/modules/common-tasks/types";
import { GetUsersResponseType, GetUserMailboxesResponseType, UserQuota, GetUserAliasesResponseType, GetUserForwardsResponseType, RestoreDeletedMessagesRequest, VacationSettings, DeletedMessage, MailSearchRequest, MailSearchResult, UserLabel, UserLabelCreatePayload, UserLabelUpdatePayload, GetUserCalendarsResponseType, CreateUserCalendarPayload, UpdateUserCalendarPayload, CalendarShareUpdate, BookingLink, CreateBookingLinkPayload, UpdateBookingLinkPayload, GetUserAddressBooksResponseType, CreateUserAddressBookPayload, UpdateUserAddressBookPayload, AddressBookShareUpdate } from "./types";
import { RateLimits } from "@/components/custom/rate-limits";
import { CollectionCount } from "@/components/custom/dav-collection-actions";
import { GetUserChannelsResponseType } from "@/modules/network-channels/types";
import { DelegatedUser, DelegatedUserEntry, SendMode, toDelegatedUsers } from "./details/delegated-users";

export interface GetUsersParams {
  limit?: number;
  anchor?: string;
  query?: string;
  domain?: string;
}

export const getUsers = async (params: GetUsersParams = {}): Promise<GetUsersResponseType> => {
  const search = new URLSearchParams(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== "")
      .map(([key, value]) => [key, String(value)])
  ).toString();
  const response = await apiClient.get<any, GetUsersResponseType>(search ? `/users?${search}` : "/users");
  return response;
};

export const listUsernames = async (params: GetUsersParams = {}): Promise<string[]> =>
  (await getUsers(params)).map((user) => user.username);

export const getUserMailboxes = async (username: string): Promise<GetUserMailboxesResponseType> => {
  const response = await apiClient.get<any, GetUserMailboxesResponseType>(
    `/users/${encodeURIComponent(username)}/mailboxes`
  );
  return response;
};

export const createUserMailbox = async (username: string, mailboxName: string): Promise<void> => {
  await apiClient.put(
    `/users/${encodeURIComponent(username)}/mailboxes/${encodeURIComponent(mailboxName)}`
  );
};

export const deleteUserMailbox = async (username: string, mailboxName: string): Promise<void> => {
  await apiClient.delete(
    `/users/${encodeURIComponent(username)}/mailboxes/${encodeURIComponent(mailboxName)}`
  );
};

export const getMailboxMessageCount = async (username: string, mailboxName: string): Promise<number> => {
  const response = await apiClient.get<any, number>(
    `/users/${encodeURIComponent(username)}/mailboxes/${encodeURIComponent(mailboxName)}/messageCount`
  );
  return response;
};

export const getMailboxUnseenCount = async (username: string, mailboxName: string): Promise<number> => {
  const response = await apiClient.get<any, number>(
    `/users/${encodeURIComponent(username)}/mailboxes/${encodeURIComponent(mailboxName)}/unseenMessageCount`
  );
  return response;
};

export const clearMailboxContent = async (username: string, mailboxName: string): Promise<RunTaskResponse> => {
  const response = await apiClient.delete<any, RunTaskResponse>(
    `/users/${encodeURIComponent(username)}/mailboxes/${encodeURIComponent(mailboxName)}/messages`
  );
  return response;
};

export const getUserQuota = async (username: string): Promise<UserQuota> => {
  const response = await apiClient.get<any, UserQuota>(
    `/quota/users/${encodeURIComponent(username)}`
  );
  return response;
};

export const updateUserQuotaSize = async (username: string, size: number): Promise<void> => {
  await apiClient.put(
    `/quota/users/${encodeURIComponent(username)}/size`,
    size,
    { headers: { "Content-Type": "application/json" } }
  );
};

export const deleteUserQuotaSize = async (username: string): Promise<void> => {
  await apiClient.delete(
    `/quota/users/${encodeURIComponent(username)}/size`
  );
};

export const updateUserQuotaCount = async (username: string, count: number): Promise<void> => {
  await apiClient.put(`/quota/users/${encodeURIComponent(username)}/count`, count, { headers: { "Content-Type": "application/json" } });
};

export const deleteUserQuotaCount = async (username: string): Promise<void> => {
  await apiClient.delete(`/quota/users/${encodeURIComponent(username)}/count`);
};

export const deleteAllUserMailboxes = async (username: string): Promise<void> => {
  await apiClient.delete(
    `/users/${encodeURIComponent(username)}/mailboxes`
  );
};

export const reindexUserMailboxes = async (
  username: string,
  params: { messagesPerSecond?: string; mode?: string; force?: boolean }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ task: "reIndex" });
  if (params.messagesPerSecond) query.set("messagesPerSecond", params.messagesPerSecond);
  if (params.mode) query.set("mode", params.mode);
  // WebAdmin answers 404 for an unknown user, unless forced
  if (params.force) query.set("force", "");
  const response = await apiClient.post<any, RunTaskResponse>(
    `/users/${encodeURIComponent(username)}/mailboxes?${query.toString()}`
  );
  return response;
};

export const subscribeAllUserMailboxes = async (
  username: string
): Promise<RunTaskResponse> => {
  const response = await apiClient.post<any, RunTaskResponse>(
    `/users/${encodeURIComponent(username)}/mailboxes?task=subscribeAll`
  );
  return response;
};

export const getUserAliases = async (username: string): Promise<GetUserAliasesResponseType> => {
  const response = await apiClient.get<any, GetUserAliasesResponseType>(
    `/address/aliases/${encodeURIComponent(username)}`
  );
  return response;
};

export const addUserAlias = async (username: string, alias: string): Promise<void> => {
  await apiClient.put(
    `/address/aliases/${encodeURIComponent(username)}/sources/${encodeURIComponent(alias)}`
  );
};

export const removeUserAlias = async (username: string, alias: string): Promise<void> => {
  await apiClient.delete(
    `/address/aliases/${encodeURIComponent(username)}/sources/${encodeURIComponent(alias)}`
  );
};

export const getUserForwards = async (username: string): Promise<GetUserForwardsResponseType> => {
  try {
    const response = await apiClient.get<any, GetUserForwardsResponseType>(
      `/address/forwards/${encodeURIComponent(username)}`
    );
    return response;
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
};

export const addUserForward = async (username: string, destination: string): Promise<void> => {
  await apiClient.put(
    `/address/forwards/${encodeURIComponent(username)}/targets/${encodeURIComponent(destination)}`
  );
};

export const removeUserForward = async (username: string, destination: string): Promise<void> => {
  await apiClient.delete(
    `/address/forwards/${encodeURIComponent(username)}/targets/${encodeURIComponent(destination)}`
  );
};

export const getUserVacation = async (username: string): Promise<VacationSettings> => {
  return apiClient.get(`/vacation/${encodeURIComponent(username)}`);
};

export const updateUserVacation = async (username: string, settings: Partial<VacationSettings>): Promise<void> => {
  await apiClient.post(`/vacation/${encodeURIComponent(username)}`, settings);
};

export const deleteUserVacation = async (username: string): Promise<void> => {
  await apiClient.delete(`/vacation/${encodeURIComponent(username)}`);
};

export interface JmapIdentityBcc {
  emailerName: string;
  mailAddress: string;
}

export interface JmapIdentityReplyTo {
  emailerName: string;
  mailAddress: string;
}

export interface JmapIdentity {
  id: string;
  name: string;
  email: string;
  mayDelete: boolean;
  textSignature: string;
  htmlSignature: string;
  sortOrder: number;
  bcc: JmapIdentityBcc[];
  replyTo: JmapIdentityReplyTo[];
}

export interface JmapIdentityCreatePayload {
  name: string;
  email: string;
  mayDelete?: boolean;
  textSignature?: string;
  htmlSignature?: string;
  sortOrder?: number;
  bcc?: { email: string; name: string }[];
  replyTo?: { email: string; name: string }[];
}

export interface JmapIdentityUpdatePayload {
  name?: string;
  textSignature?: string;
  htmlSignature?: string;
  sortOrder?: number;
  bcc?: { email: string; name: string }[];
  replyTo?: { email: string; name: string }[];
}

export const getUserIdentities = async (username: string): Promise<JmapIdentity[]> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/identities`);
};

export const createUserIdentity = async (username: string, payload: JmapIdentityCreatePayload): Promise<void> => {
  await apiClient.post(`/users/${encodeURIComponent(username)}/identities`, payload);
};

export const updateUserIdentity = async (username: string, identityId: string, payload: JmapIdentityUpdatePayload): Promise<void> => {
  await apiClient.put(`/users/${encodeURIComponent(username)}/identities/${encodeURIComponent(identityId)}`, payload);
};

export const deleteUserIdentity = async (username: string, identityId: string): Promise<void> => {
  await apiClient.delete(`/users/${encodeURIComponent(username)}/identities/${encodeURIComponent(identityId)}`);
};

export const getAllowedFromHeaders = async (username: string): Promise<string[]> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/allowedFromHeaders`);
};

export const getDelegatedUsers = async (username: string): Promise<DelegatedUser[]> => {
  const entries: DelegatedUserEntry[] = await apiClient.get(`/users/${encodeURIComponent(username)}/authorizedUsers?details=true`);
  return toDelegatedUsers(entries);
};

/**
 * Adds a delegated user, or changes how an already delegated one sends. Without a mode, a new
 * delegated user sends as the base user and an existing one keeps their mode.
 */
export const addDelegatedUser = async (username: string, delegated: string, sendMode?: SendMode): Promise<void> => {
  const query = sendMode ? `?sendAs=${sendMode === "sendAs"}` : "";
  await apiClient.put(`/users/${encodeURIComponent(username)}/authorizedUsers/${encodeURIComponent(delegated)}${query}`);
};

export const removeDelegatedUser = async (username: string, delegated: string): Promise<void> => {
  await apiClient.delete(`/users/${encodeURIComponent(username)}/authorizedUsers/${encodeURIComponent(delegated)}`);
};

export const getUserTeamMailboxes = async (username: string): Promise<{ name: string; emailAddress: string }[]> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/team-mailboxes`);
};

export const getUserChannels = async (username: string): Promise<GetUserChannelsResponseType> => {
  return apiClient.get(`/servers/channels/${encodeURIComponent(username)}`);
};

export const disconnectUserChannels = async (username: string): Promise<void> => {
  await apiClient.delete(`/servers/channels/${encodeURIComponent(username)}`);
};

export const renameUser = async (
  username: string,
  newUsername: string,
  options?: { force?: boolean; fromStep?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "rename" });
  if (options?.force) query.set("force", "");
  if (options?.fromStep) query.set("fromStep", options.fromStep);
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/rename/${encodeURIComponent(newUsername)}?${query.toString()}`
  );
};

export const deleteUserData = async (
  username: string,
  fromStep?: string
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "deleteData" });
  if (fromStep) query.set("fromStep", fromStep);
  return apiClient.post(
    `/users/${encodeURIComponent(username)}?${query.toString()}`
  );
};

export const restoreDeletedMessages = async (
  username: string,
  body: RestoreDeletedMessagesRequest
): Promise<RunTaskResponse> => {
  return apiClient.post(
    `/deletedMessages/users/${encodeURIComponent(username)}?action=restore`,
    body
  );
};

export const searchDeletedMessages = async (
  username: string,
  body: RestoreDeletedMessagesRequest
): Promise<DeletedMessage[]> => {
  return apiClient.post(
    `/deletedMessages/users/${encodeURIComponent(username)}/messages`,
    body
  );
};

/**
 * The raw MIME content of one message of a user's Deleted Message Vault.
 *
 * API: `GET /deletedMessages/users/{user}/messages/{messageId}`, answering `message/rfc822`.
 * Read as a Blob so that it can be shown as text or saved as an `.eml` file unchanged.
 */
export const getDeletedMessageContent = async (username: string, messageId: string): Promise<Blob> => {
  return apiClient.get(
    `/deletedMessages/users/${encodeURIComponent(username)}/messages/${encodeURIComponent(messageId)}`,
    { headers: { Accept: "message/rfc822" }, responseType: "blob" }
  );
};

export const getUserRateLimits =async (username: string): Promise<RateLimits> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/ratelimits`);
};

export const updateUserRateLimits = async (username: string, limits: Partial<RateLimits>): Promise<void> => {
  await apiClient.put(`/users/${encodeURIComponent(username)}/ratelimits`, limits, {
    headers: { "Content-Type": "application/json" },
  });
};

export interface UserMappingEntry {
  type: string;
  mapping: string;
}

export const getUserMappings = async (username: string): Promise<UserMappingEntry[]> => {
  return apiClient.get(`/mappings/user/${encodeURIComponent(username)}`);
};

export const getUserMappingSources = async (
  username: string,
  type: "group" | "forward" | "address" | "alias"
): Promise<string[]> => {
  return apiClient.get(`/mappings/sources/${encodeURIComponent(username)}?type=${type}`);
};

export const deleteUserMappingSources = async (
  username: string,
  type: "group" | "forward" | "address" | "alias"
): Promise<void> => {
  await apiClient.delete(`/mappings/sources/${encodeURIComponent(username)}?type=${type}`);
};

export const searchUserMails = async (
  username: string,
  body: MailSearchRequest,
  params: { limit?: number; offset?: number }
): Promise<MailSearchResult[]> => {
  const query = new URLSearchParams();
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/mails?${query.toString()}`,
    body
  );
};

export const getUserLabels = async (username: string): Promise<UserLabel[]> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/labels`);
};

export const createUserLabel = async (username: string, payload: UserLabelCreatePayload): Promise<UserLabel> => {
  return apiClient.post(`/users/${encodeURIComponent(username)}/labels`, payload);
};

export const updateUserLabel = async (username: string, labelId: string, payload: UserLabelUpdatePayload): Promise<void> => {
  await apiClient.patch(`/users/${encodeURIComponent(username)}/labels/${encodeURIComponent(labelId)}`, payload);
};

export const deleteUserLabel = async (username: string, labelId: string): Promise<void> => {
  await apiClient.delete(`/users/${encodeURIComponent(username)}/labels/${encodeURIComponent(labelId)}`);
};

export const getUserJmapSettings = async (username: string): Promise<Record<string, string>> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/jmap/settings`);
};

export const updateUserJmapSettings = async (username: string, settings: Record<string, string>): Promise<void> => {
  await apiClient.put(`/users/${encodeURIComponent(username)}/jmap/settings`, settings, {
    headers: { "Content-Type": "application/json" },
  });
};

export const cleanupUserMailbox = async (
  username: string,
  mailbox: "Trash" | "Spam",
  olderThan: string
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ olderThan, mailbox, user: username, useSavedDate: "" });
  return apiClient.delete(`/messages?${query.toString()}`);
};

export const recomputeFastViewProjection = async (
  username: string,
  params: { messagesPerSecond?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ task: "recomputeFastViewProjectionItems" });
  if (params.messagesPerSecond) query.set("messagesPerSecond", params.messagesPerSecond);
  const response = await apiClient.post<any, RunTaskResponse>(
    `/users/${encodeURIComponent(username)}/mailboxes?${query.toString()}`
  );
  return response;
};

export const provisionUserTemplates = async (
  username: string,
  params: { from: string; folderName?: string; overwriteExisting?: boolean; prune?: boolean }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "provision", from: params.from });
  if (params.folderName) query.set("folderName", params.folderName);
  if (params.overwriteExisting) query.set("overwriteExisting", "true");
  if (params.prune) query.set("prune", "true");
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/templates?${query.toString()}`
  );
};

// ---------------------------------------------------------------------------
// Calendar-specific user functions
// ---------------------------------------------------------------------------

const CONTENT_TYPE_ICS = "text/calendar";
const CONTENT_TYPE_VCARD = "text/vcard";

export const tierUserData = async (
  username: string,
  params: { tiering: string; messagesPerSecond?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ tiering: params.tiering });
  if (params.messagesPerSecond) query.set("messagesPerSecond", params.messagesPerSecond);
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/data?${query.toString()}`
  );
};

export const getUserCalendars = async (username: string): Promise<GetUserCalendarsResponseType> => {
  return apiClient.get<any, GetUserCalendarsResponseType>(
    `/users/${encodeURIComponent(username)}/calendars`
  );
};

export const createUserCalendar = async (
  username: string,
  payload: CreateUserCalendarPayload
): Promise<{ id: string }> => {
  return apiClient.post<any, { id: string }>(
    `/users/${encodeURIComponent(username)}/calendars`,
    payload
  );
};

export const updateUserCalendar = async (
  username: string,
  calendarId: string,
  payload: UpdateUserCalendarPayload
): Promise<void> => {
  await apiClient.patch(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}`,
    payload
  );
};

export const deleteUserCalendar = async (username: string, calendarId: string): Promise<void> => {
  await apiClient.delete(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}`
  );
};

export const updateUserCalendarInvitees = async (
  username: string,
  calendarId: string,
  share: CalendarShareUpdate
): Promise<void> => {
  await apiClient.post(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}/invitee`,
    { share }
  );
};

export const setUserCalendarPublicRight = async (
  username: string,
  calendarId: string,
  publicRight: string
): Promise<void> => {
  await apiClient.post(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}/publicRight`,
    { public_right: publicRight }
  );
};

// Number of calendar objects (.ics) held by the calendar, shared ones included.
export const getUserCalendarEventCount = async (
  username: string,
  calendarId: string
): Promise<CollectionCount> => {
  return apiClient.get<any, CollectionCount>(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}/eventCount`
  );
};

// The whole calendar as a single ICS document.
export const exportUserCalendar = async (username: string, calendarId: string): Promise<Blob> => {
  return apiClient.post<any, Blob>(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}?action=export`,
    undefined,
    { headers: { Accept: CONTENT_TYPE_ICS }, responseType: "blob" }
  );
};

// Schedules an asynchronous task importing the events of an ICS document into
// the calendar. Returns the id of the task to monitor.
export const importUserCalendar = async (
  username: string,
  calendarId: string,
  ics: string
): Promise<RunTaskResponse> => {
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/calendars/${encodeURIComponent(calendarId)}?action=import`,
    ics,
    { headers: { "Content-Type": CONTENT_TYPE_ICS } }
  );
};

export const getUserBookingLinks = async (username: string): Promise<BookingLink[]> => {
  return apiClient.get(`/users/${encodeURIComponent(username)}/booking-links`);
};

export const createUserBookingLink = async (
  username: string,
  payload: CreateBookingLinkPayload
): Promise<{ bookingLinkPublicId: string }> => {
  return apiClient.post(`/users/${encodeURIComponent(username)}/booking-links`, payload);
};

export const updateUserBookingLink = async (
  username: string,
  publicId: string,
  payload: UpdateBookingLinkPayload
): Promise<void> => {
  await apiClient.patch(
    `/users/${encodeURIComponent(username)}/booking-links/${encodeURIComponent(publicId)}`,
    payload
  );
};

export const deleteUserBookingLink = async (username: string, publicId: string): Promise<void> => {
  await apiClient.delete(
    `/users/${encodeURIComponent(username)}/booking-links/${encodeURIComponent(publicId)}`
  );
};

export const resetUserBookingLinkPublicId = async (
  username: string,
  publicId: string
): Promise<{ bookingLinkPublicId: string }> => {
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/booking-links/${encodeURIComponent(publicId)}/reset`
  );
};

// Schedules an asynchronous task that deletes every calendar event created
// through the given booking link. Returns the id of the task to monitor.
export const deleteUserBookingLinkEvents = async (
  username: string,
  publicId: string
): Promise<{ taskId: string }> => {
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/booking-links/${encodeURIComponent(publicId)}?action=deleteEvents`
  );
};

export const getUserAddressBooks = async (username: string): Promise<GetUserAddressBooksResponseType> => {
  return apiClient.get<any, GetUserAddressBooksResponseType>(
    `/users/${encodeURIComponent(username)}/addressbooks`
  );
};

export const createUserAddressBook = async (
  username: string,
  payload: CreateUserAddressBookPayload
): Promise<{ id: string }> => {
  return apiClient.post<any, { id: string }>(
    `/users/${encodeURIComponent(username)}/addressbooks`,
    payload
  );
};

// Number of contacts held by the address book; for a shared one, the contacts
// of its source address book.
export const getUserAddressBookContactCount = async (
  username: string,
  addressBookId: string
): Promise<CollectionCount> => {
  return apiClient.get<any, CollectionCount>(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}/contactCount`
  );
};

// The whole address book as a single vCard document.
export const exportUserAddressBook = async (
  username: string,
  addressBookId: string
): Promise<Blob> => {
  return apiClient.post<any, Blob>(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}?action=export`,
    undefined,
    { headers: { Accept: CONTENT_TYPE_VCARD }, responseType: "blob" }
  );
};

// Schedules an asynchronous task importing vCards into the address book.
// Returns the id of the task to monitor.
export const importUserAddressBook = async (
  username: string,
  addressBookId: string,
  vcards: string
): Promise<RunTaskResponse> => {
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}?action=import`,
    vcards,
    { headers: { "Content-Type": CONTENT_TYPE_VCARD } }
  );
};

// Renames the address book and/or changes its description. System address
// books (e.g. `contacts`) are rejected by the server.
export const updateUserAddressBook = async (
  username: string,
  addressBookId: string,
  payload: UpdateUserAddressBookPayload
): Promise<void> => {
  await apiClient.patch(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}`,
    payload
  );
};

export const deleteUserAddressBook = async (username: string, addressBookId: string): Promise<void> => {
  await apiClient.delete(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}`
  );
};

export const setUserAddressBookPublicRight = async (
  username: string,
  addressBookId: string,
  publicRight: string
): Promise<void> => {
  await apiClient.post(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}/publicRight`,
    { public_right: publicRight }
  );
};

export const updateUserAddressBookInvitees = async (
  username: string,
  addressBookId: string,
  share: AddressBookShareUpdate
): Promise<void> => {
  await apiClient.post(
    `/users/${encodeURIComponent(username)}/addressbooks/${encodeURIComponent(addressBookId)}/invitee`,
    share
  );
};

export const republishUserContacts = async (
  username: string,
  params: { contactsPerSecond?: string }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ action: "republish" });
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  return apiClient.post(
    `/users/${encodeURIComponent(username)}/contacts?${query.toString()}`
  );
};

export const archiveUserCalendarEvents = async (
  username: string,
  params: {
    createdBefore?: string;
    lastModifiedBefore?: string;
    masterDtStartBefore?: string;
    isRejected?: string;
    isNotRecurring?: string;
    eventsPerSecond?: string;
  }
): Promise<RunTaskResponse> => {
  const query = new URLSearchParams({ task: "archive" });
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  return apiClient.post(
    `/calendars/${encodeURIComponent(username)}?${query.toString()}`
  );
};
