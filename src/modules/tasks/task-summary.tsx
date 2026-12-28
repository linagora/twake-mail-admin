import { Fragment, useCallback } from "react";
import { Link } from "react-router";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { TaskDetailResponse, TaskStatus } from "@/modules/common-tasks/types";
import { cancelTask, getTaskDetail } from "@/modules/common-tasks/api-client";
import { currentLocale } from "@/i18n/locale";
import UserLink from "@/components/custom/user-link";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { getResource, getTeamAddressBook, getTeamCalendars } from "@/modules/domains/api-client";
import { useDomain } from "@/modules/domain-admin/domain-context";

// The additionalInformation keys holding a user, shown as a link to their page
const USER_KEYS = new Set(["username", "user", "oldUser", "newUser", "targetUser", "sourceUser"]);

/**
 * A task as the operator reads it, shared by the detail dialog of the Tasks list and by the
 * task page every "Task created" toast leads to: same fields, same labels.
 */

export const STATUS_COLORS: Record<string, string> = {
  [TaskStatus.COMPLETED]: "bg-green-100 text-green-800",
  [TaskStatus.FAILED]: "bg-red-100 text-red-800",
  [TaskStatus.IN_PROGRESS]: "bg-primary/10 text-primary",
  [TaskStatus.WAITING]: "bg-yellow-100 text-yellow-800",
  [TaskStatus.CANCELLED]: "bg-gray-100 text-gray-600",
  [TaskStatus.CANCEL_REQUESTED]: "bg-orange-100 text-orange-800",
};

const STATUS_LABEL_KEYS: Record<string, string> = {
  "": "tasks.all",
  [TaskStatus.WAITING]: "tasks.waiting",
  [TaskStatus.IN_PROGRESS]: "tasks.inProgress",
  [TaskStatus.CANCEL_REQUESTED]: "tasks.cancelRequested",
  [TaskStatus.COMPLETED]: "tasks.completed",
  [TaskStatus.CANCELLED]: "tasks.cancelled",
  [TaskStatus.FAILED]: "tasks.failed",
};

export const statusLabel = (t: TFunction, status: string): string =>
  STATUS_LABEL_KEYS[status] ? t(STATUS_LABEL_KEYS[status]) : status;

/**
 * Cancels a task, then says what became of it: WebAdmin accepts cancelling a task that ended
 * meanwhile, which stays completed or failed. Throws when the cancellation is refused.
 */
export async function cancelAndReport(t: TFunction, id: string, domain?: string): Promise<string> {
  await cancelTask(id, domain);
  try {
    const { status } = await getTaskDetail(id, domain);
    if (status === TaskStatus.COMPLETED || status === TaskStatus.FAILED) {
      return t("tasks.alreadyEnded", { status: statusLabel(t, status) });
    }
  } catch {
    // Not readable: the cancellation itself was accepted
  }
  return t("tasks.taskCancelled");
}

// Still running: a page showing it refreshes itself until it is over
export const isRunning = (status: TaskStatus): boolean =>
  status === TaskStatus.WAITING || status === TaskStatus.IN_PROGRESS || status === TaskStatus.CANCEL_REQUESTED;

export function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  try {
    const dt = new Date(d);
    return `${dt.toLocaleDateString(currentLocale())} ${dt.toLocaleTimeString(currentLocale())}`;
  } catch {
    return d;
  }
}

// A task ends by completing, failing or being cancelled: WebAdmin sets the matching date only
// (spelled canceledDate, with a single L, unlike cancelledFrom)
export function endDate(task: TaskDetailResponse): string | null {
  return task.completedDate ?? task.failedDate ?? task.canceledDate ?? null;
}

/** "0.17 s", "3 min 12 s", "2 h 05 min": from the start to the end of the task. */
export function formatDuration(t: TFunction, milliseconds: number): string {
  const seconds = milliseconds / 1000;
  if (seconds < 60) {
    return t("tasks.durationSeconds", {
      value: seconds.toLocaleString(currentLocale(), { maximumFractionDigits: seconds < 10 ? 2 : 0 }),
    });
  }
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes < 60) return t("tasks.durationMinutes", { min: totalMinutes, sec: Math.floor(seconds % 60) });
  return t("tasks.durationHours", { h: Math.floor(totalMinutes / 60), min: String(totalMinutes % 60).padStart(2, "0") });
}

function duration(task: TaskDetailResponse): number | null {
  const ended = endDate(task);
  if (!task.startedDate || !ended) return null;
  const ms = new Date(ended).getTime() - new Date(task.startedDate).getTime();
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

// Readable labels of the additionalInformation keys met most; unknown keys show as-is
const DETAIL_LABEL_KEYS: Record<string, string> = {
  repositoryPath: "tasks.info.repositoryPath",
  initialCount: "tasks.info.initialCount",
  remainingCount: "tasks.info.remainingCount",
  processedUserCount: "tasks.info.processedUserCount",
  failedUsers: "tasks.info.failedUsers",
  username: "tasks.info.username",
  user: "tasks.info.username",
  // Rename user (UsernameChangeTask)
  oldUser: "tasks.info.oldUser",
  newUser: "tasks.info.newUser",
  mailboxId: "tasks.info.mailboxId",
  domain: "tasks.info.domain",
  processedMailboxes: "tasks.info.processedMailboxes",
  failedMailboxes: "tasks.info.failedMailboxes",
  processedMessageCount: "tasks.info.processedMessageCount",
  failedMessageCount: "tasks.info.failedMessageCount",
  // Data tiering (UserDataTieringTask)
  tieredMessageCount: "tasks.info.tieredMessageCount",
  timestamp: "tasks.info.timestamp",
  // Calendar tasks: archival, imports
  targetUser: "tasks.info.username",
  calendarType: "tasks.info.calendarType",
  calendarId: "tasks.info.calendarId",
  totalEventCount: "tasks.info.totalEventCount",
  importedEventCount: "tasks.info.importedEventCount",
  archivedEventCount: "tasks.info.archivedEventCount",
  failedEventCount: "tasks.info.failedEventCount",
  processedEventCount: "tasks.info.processedEventCount",
  addressBookId: "tasks.info.addressBookId",
  totalContactCount: "tasks.info.totalContactCount",
  importedContactCount: "tasks.info.importedContactCount",
  failedContactCount: "tasks.info.failedContactCount",
  // Add missing fields of registered users
  processedUsers: "tasks.info.processedUserCount",
  upgradedUsers: "tasks.info.upgradedUsers",
  errorCount: "tasks.info.errorCount",
  // Reindexing and vault restores
  successfullyReprocessedMailCount: "tasks.info.reprocessedMailCount",
  failedReprocessedMailCount: "tasks.info.failedReprocessedMailCount",
  mailboxFailures: "tasks.info.failedMailboxes",
  successfulRestoreCount: "tasks.info.restoredCount",
  errorRestoreCount: "tasks.info.failedRestoreCount",
  // Team mailbox vault restore
  teamMailboxAddress: "tasks.info.teamMailbox",
  // Templates provisioning of a user or a domain: its options as the dialog names them
  sourceUser: "provisionTemplates.sourceUser",
  folderName: "provisionTemplates.folderName",
  overwriteExisting: "provisionTemplates.overwriteExisting",
  prune: "provisionTemplates.prune",
  usersPerSecond: "provisionTemplates.usersPerSecond",
  appliedTemplates: "tasks.info.appliedTemplates",
  skippedTemplates: "tasks.info.skippedTemplates",
  removedTemplates: "tasks.info.removedTemplates",
  // Recompute mailbox quota: a quota root is a user
  processedQuotaRoots: "tasks.info.processedUserCount",
  failedQuotaRoots: "tasks.info.failedUsers",
  // Trash and Spam cleanups (ExpireMailboxTask)
  mailboxesProcessed: "tasks.info.processedMailboxes",
  mailboxesFailed: "tasks.info.failedMailboxes",
  mailboxesExpired: "tasks.info.mailboxesExpired",
  messagesDeleted: "tasks.info.messagesDeleted",
  mailbox: "tasks.info.folder",
  olderThan: "tasks.info.olderThan",
  // Populate email query view: counted per mailbox, per user on older backends
  processedMailboxCount: "tasks.info.processedMailboxes",
  failedMailboxCount: "tasks.info.failedMailboxes",
  failedUserCount: "tasks.info.failedUsers",
  // Subscribe to all mailboxes
  subscribedCount: "tasks.info.subscribedCount",
  unsubscribedCount: "tasks.info.unsubscribedCount",
  // Twake Space purge and reindex
  deletedTeamMailboxes: "tasks.info.deletedTeamMailboxes",
  failedTeamMailboxes: "tasks.info.failedTeamMailboxes",
  indexedSpaces: "tasks.info.indexedSpaces",
  // Rspamd spam and ham reports (runningOptions is left to the raw JSON)
  spamMessageCount: "tasks.info.spamMessageCount",
  reportedSpamMessageCount: "tasks.info.reportedSpamMessageCount",
  hamMessageCount: "tasks.info.hamMessageCount",
  reportedHamMessageCount: "tasks.info.reportedHamMessageCount",
  // Mail usage report to Twake Workplace
  reportedMailboxes: "tasks.info.reportedMailboxes",
  // Event dead letter redeliveries (of a group, of all groups, of one event)
  successfulRedeliveriesCount: "tasks.info.successfulRedeliveriesCount",
  failedRedeliveriesCount: "tasks.info.failedRedeliveriesCount",
  group: "tasks.info.group",
  insertionId: "tasks.info.insertionId",
  // Prune of the sync change logs of Sabre
  calendarChangesDeleted: "tasks.info.calendarChangesDeleted",
  addressBookChangesDeleted: "tasks.info.addressBookChangesDeleted",
  // Contact autocomplete reindexing (failedContactCount and failedUserCount are labelled above)
  processedContactCount: "tasks.info.processedContactCount",
  failedAddressBookCount: "tasks.info.failedAddressBookCount",
  failedDomainCount: "tasks.info.failedDomainCount",
};

// A list of names or ids, e.g. the failed users. An empty list tells nothing of its items:
// only a labelled key vouches it is a list of names, not of objects left to the raw JSON
// The team mailbox quota recomputation counts team mailboxes, not users
const RECOMPUTE_TEAM_MAILBOX_QUOTAS: string = "recompute-quota-team-mailboxes";
const TEAM_MAILBOX_QUOTA_LABEL_KEYS: Record<string, string> = {
  processedQuotaRoots: "tasks.info.processedTeamMailboxes",
  failedQuotaRoots: "tasks.info.failedTeamMailboxes",
};

// Unsent mails of the Twake Calendar side service: their resend and deletion count mails
const RESEND_UNSENT_MAILS: string = "resend-unsent-mails";
const DELETE_UNSENT_MAILS: string = "delete-unsent-mails";
const PURGE_UNSENT_MAILS: string = "purge-unsent-mails";
const UNSENT_MAILS_FILTER_LABEL_KEYS: Record<string, string> = {
  failedCount: "tasks.info.failedMailCount",
  sender: "unsentMails.sender",
  recipient: "unsentMails.recipient",
  limit: "tasks.info.limit",
};

// Reports the usage of every mailbox to Twake Workplace (mail usage module of TMail)
const MAIL_USAGE_REPORT: string = "mail-usage-report";

// The prune of the sync change logs: the side service only relays it to Sabre
const PRUNE_SYNC_CHANGES: string = "prune-sync-changes";

// Reindexes the owned address books into the contact autocomplete index, of everyone, a domain or a user
const REINDEX_CONTACT_AUTOCOMPLETE: string = "reindex-contact-autocomplete";
// A count above 0 ends the reindexing PARTIAL, which the task manager reports as failed
const CONTACT_AUTOCOMPLETE_FAILURE_COUNTERS: readonly string[] = [
  "failedContactCount", "failedAddressBookCount", "failedUserCount", "failedDomainCount",
];

// Labels of the keys a task type gives its own meaning, before the common ones
const TYPE_DETAIL_LABEL_KEYS: Record<string, Record<string, string>> = {
  [RECOMPUTE_TEAM_MAILBOX_QUOTAS]: TEAM_MAILBOX_QUOTA_LABEL_KEYS,
  [RESEND_UNSENT_MAILS]: {
    ...UNSENT_MAILS_FILTER_LABEL_KEYS,
    sentCount: "tasks.info.sentMailCount",
    unsentMailId: "tasks.info.unsentMail",
  },
  [DELETE_UNSENT_MAILS]: {
    ...UNSENT_MAILS_FILTER_LABEL_KEYS,
    deletedCount: "tasks.info.deletedMailCount",
  },
  [PURGE_UNSENT_MAILS]: {
    createdBefore: "tasks.info.mailsCreatedBefore",
    deletedCount: "tasks.info.deletedMailCount",
    failedCount: "tasks.info.failedMailCount",
  },
};

// What a failure of a task type means, when the error itself is not reported
const FAILURE_NOTE_KEYS: Record<string, string> = {
  [PRUNE_SYNC_CHANGES]: "tasks.failureNote.pruneSyncChanges",
};

const isPartialContactAutocompleteReindex = (task: TaskDetailResponse): boolean =>
  task.type === REINDEX_CONTACT_AUTOCOMPLETE
    && CONTACT_AUTOCOMPLETE_FAILURE_COUNTERS.some((key) => Number(task.additionalInformation?.[key]) > 0);

const failureNoteKey = (task: TaskDetailResponse): string | undefined => {
  if (task.status !== TaskStatus.FAILED) return undefined;
  return isPartialContactAutocompleteReindex(task)
    ? "tasks.failureNote.contactAutocompleteReindexPartial"
    : FAILURE_NOTE_KEYS[task.type];
};

// Instants of the details, formatted as the dates of the task: the cutoff of the unsent mails purge
const isDateDetail = (task: TaskDetailResponse, key: string) =>
  key === "timestamp" || (task.type === PURGE_UNSENT_MAILS && key === "createdBefore");

const detailLabelKey = (task: TaskDetailResponse, key: string): string | undefined =>
  TYPE_DETAIL_LABEL_KEYS[task.type]?.[key] ?? DETAIL_LABEL_KEYS[key];

// The address of a team mailbox from its quota root: #TeamMailbox&sales@acme.com@acme.com is sales@acme.com
const TEAM_MAILBOX_QUOTA_ROOT_PREFIX = "#TeamMailbox&";
const teamMailboxOfQuotaRoot = (quotaRoot: string): string => {
  if (!quotaRoot.startsWith(TEAM_MAILBOX_QUOTA_ROOT_PREFIX)) return quotaRoot;
  const qualified = quotaRoot.slice(TEAM_MAILBOX_QUOTA_ROOT_PREFIX.length);
  const at = qualified.lastIndexOf("@");
  return at > 0 ? qualified.slice(0, at) : qualified;
};

const isListOfNames = (key: string, value: unknown) =>
  Array.isArray(value)
  && (value.length > 0 ? value.every((item) => typeof item !== "object") : key in DETAIL_LABEL_KEYS);

// Shown above the details already, or nested values left to the raw JSON
const isDetailShown = (key: string, value: unknown) =>
  value !== null && value !== undefined && key !== "type"
  && (typeof value !== "object" || isListOfNames(key, value));

// A Trash or Spam cleanup (ExpireMailboxTask) nests its user, folder and age under runningOptions
const EXPIRE_MAILBOX_TASK: string = "ExpireMailboxTask";
const EXPIRE_OPTION_KEYS = ["user", "mailbox", "olderThan"] as const;

const expireOptions = (task: TaskDetailResponse): Record<string, unknown> => {
  const options = task.type === EXPIRE_MAILBOX_TASK ? task.additionalInformation?.runningOptions : undefined;
  return options && typeof options === "object" ? options : {};
};

// The details of a task, its cleanup options first: they tell what the counters are about
const detailEntries = (task: TaskDetailResponse): [string, unknown][] => {
  const options = expireOptions(task);
  return [
    ...EXPIRE_OPTION_KEYS.map((key): [string, unknown] => [key, options[key]]),
    ...Object.entries(task.additionalInformation ?? {}),
  ].filter(([key, value]) => isDetailShown(key, value));
};

// A list of names or ids, e.g. the failed users: its items, or a dash when empty
// Options such as overwriteExisting read "Yes" / "No", as the dialog that set them
const detailText = (t: TFunction, value: unknown) =>
  typeof value === "boolean" ? t(value ? "common.yes" : "common.no")
    : Array.isArray(value) ? (value.length > 0 ? value.join(", ") : "—")
    : String(value);

// Values of calendarType named in the UI language
const CALENDAR_TYPE_KEYS: Record<string, string> = {
  "team-calendar": "tasks.info.calendarTypes.team-calendar",
  resource: "tasks.info.calendarTypes.resource",
};

/**
 * The name of each WebAdmin task type, as the button that starts it reads: the operator finds
 * on the Tasks list the words they clicked, not the internal key (BlobGCTask, user-reindexing).
 * Keys are the `type` WebAdmin reports in GET /tasks/{id}, values i18n keys. Several types may
 * share a name: the same button starts a different task on James and on TMail.
 */
export const TASK_TYPE_LABEL_KEYS: Record<string, string> = {
  // Common Tasks (mail)
  "full-reindexing": "taskTypes.fullReindexing",
  "solve-mailbox-inconsistencies": "commonTasks.fixMailboxInconsistencies",
  "solve-message-inconsistencies": "commonTasks.fixMessageInconsistencies",
  "recompute-mailbox-counters": "commonTasks.recomputeMailboxCounters",
  "recompute-current-quotas": "commonTasks.recomputeMailboxQuota",
  "cassandra-mappings-solve-inconsistencies": "commonTasks.fixMappingDenormalization",
  UploadRepositoryCleanupTask: "commonTasks.cleanupJmapUploads",
  BlobGCTask: "commonTasks.blobGarbageCollection",
  ContactIndexing: "commonTasks.reindexContacts",
  DeletedMessageVaultDeleteExpiredMessagesTask: "commonTasks.purgeDeletedMessages",
  "deleted-messages-delete": "commonTasks.purgeDeletedMessages",
  // TMail purges the expired messages of the vault by removing whole blob buckets
  "tmail-deleted-messages-blob-store-based-garbage-collection": "commonTasks.purgeDeletedMessages",
  PopulateEmailQueryViewTask: "commonTasks.populateEmailQueryView",
  ExpireMailboxTask: "taskTypes.expireMailbox",
  "tasks-cleanup": "commonTasks.cleaningUpOldTasks",
  "twake-space-purge": "taskTypes.twakeSpacePurge",
  "twake-space-reindex": "taskTypes.twakeSpaceReindex",
  [MAIL_USAGE_REPORT]: "commonTasks.reportMailUsage",
  FeedSpamToRspamdTask: "commonTasks.rspamdReportSpam",
  FeedHamToRspamdTask: "commonTasks.rspamdReportHam",
  "cassandra-migration": "cassandra.upgradeTitle",
  // User tasks
  "user-reindexing": "users.tasks.reindexAll",
  "mailbox-reindexing": "taskTypes.mailboxReindexing",
  SubscribeAllTask: "users.tasks.subscribeAll",
  RecomputeUserFastViewProjectionItemsTask: "users.tasks.fastView",
  "deleted-messages-restore": "users.tasks.restoreDeleted",
  "team-mailbox-deleted-messages-restore": "taskTypes.teamMailboxRestoreDeleted",
  [RECOMPUTE_TEAM_MAILBOX_QUOTAS]: "taskTypes.recomputeTeamMailboxQuotas",
  UsernameChangeTask: "users.tasks.renameUser",
  DeleteUserDataTask: "users.tasks.deleteData",
  UserDataTieringTask: "users.tasks.tierData",
  UserTemplatesProvisionTask: "users.tasks.provisionTemplates",
  ClearMailboxContentTask: "users.mailboxes.clearTooltip",
  // Domain tasks
  DomainTemplatesProvisionTask: "domains.tasks.provisionTemplates",
  DeleteUsersDataOfDomainTask: "domains.tasks.deleteAllData",
  // Mail repositories and dead-lettered events
  "reprocessing-all": "mailRepositories.reprocessAll",
  "reprocessing-one": "mailRepositories.reprocessMailTooltip",
  "clear-mail-repository": "mailRepositories.clearAll",
  "event-dead-letters-redeliver-group": "eventDeadletter.redeliverGroupAction",
  "event-dead-letters-redeliver-all": "eventDeadletter.redeliverAll",
  "event-dead-letters-redeliver-one": "taskTypes.redeliverOneEvent",
  // Calendar
  "import-ldap-users": "commonTasks.importLdapUsers",
  "sync-domain-members-contacts-ldap-to-dav": "commonTasks.domainMemberSync",
  "reindex-calendar-events": "commonTasks.calendarEventReindex",
  "calendar-archival": "commonTasks.calendarEventArchival",
  "schedule-alarms": "commonTasks.alarmRescheduling",
  "add-missing-fields": "commonTasks.addMissingFields",
  "republish-common-contacts": "commonTasks.republishCommonContacts",
  "clear-domain-members-contacts-dav": "commonTasks.clearDomainMembersContacts",
  "calendar-import": "users.calendars.importTitle",
  "domain-calendar-import": "users.calendars.importTitle",
  "addressbook-import": "users.addressBooks.importTitle",
  "domain-addressbook-import": "users.addressBooks.importTitle",
  "domain-addressbook-copy": "domains.addressBookCounts.copy.title",
  "domain-addressbook-clear": "taskTypes.domainAddressBookClear",
  "booking-link-event-deletion": "taskTypes.bookingLinkEventDeletion",
  [RESEND_UNSENT_MAILS]: "unsentMails.resendAllTitle",
  [DELETE_UNSENT_MAILS]: "unsentMails.deleteAllTitle",
  [PURGE_UNSENT_MAILS]: "unsentMails.purgeTitle",
  [PRUNE_SYNC_CHANGES]: "taskTypes.pruneSyncChanges",
  [REINDEX_CONTACT_AUTOCOMPLETE]: "taskTypes.contactAutocompleteReindex",
};

/** The task types of Twake Calendar's WebAdmin; the others are run by James or TMail. */
export const CALENDAR_TASK_TYPES: ReadonlySet<string> = new Set([
  "import-ldap-users",
  "sync-domain-members-contacts-ldap-to-dav",
  "reindex-calendar-events",
  "calendar-archival",
  "schedule-alarms",
  "add-missing-fields",
  "republish-common-contacts",
  "clear-domain-members-contacts-dav",
  "calendar-import",
  "domain-calendar-import",
  "addressbook-import",
  "domain-addressbook-import",
  "domain-addressbook-copy",
  "domain-addressbook-clear",
  "booking-link-event-deletion",
  "resend-unsent-mails",
  "delete-unsent-mails",
  "purge-unsent-mails",
  PRUNE_SYNC_CHANGES,
  REINDEX_CONTACT_AUTOCOMPLETE,
]);

/** The task types both WebAdmins run: deleting the data of a user or of a whole domain. */
export const SHARED_TASK_TYPES: ReadonlySet<string> = new Set(["DeleteUserDataTask", "DeleteUsersDataOfDomainTask"]);

/**
 * The versions of a task's details (additionalInformation.type), named as the task they belong to.
 * Kept apart from TASK_TYPE_LABEL_KEYS, which feeds the Tasks type picker: the `type` of the task
 * does not change, and GET /tasks?type= would find nothing with these values.
 * -v2 is what James reported before it settled on V2.
 */
const DETAILS_VERSION_TASK_TYPES: Record<string, string> = {
  PopulateEmailQueryViewTaskV2: "PopulateEmailQueryViewTask",
  "PopulateEmailQueryViewTask-v2": "PopulateEmailQueryViewTask",
};

/** The task type behind a versioned one: both versions are the same task for the operator. */
export const canonicalTaskType = (type: string): string => DETAILS_VERSION_TASK_TYPES[type] ?? type;

/** The name of a task type in the UI language; an unknown type as WebAdmin names it. */
export const taskTypeLabel = (t: TFunction, type: string): string => {
  const labelKey = TASK_TYPE_LABEL_KEYS[canonicalTaskType(type)];
  return labelKey ? t(labelKey) : type;
};

type CleanedFolder = "Trash" | "Spam";

const isCleanedFolder = (mailbox: unknown): mailbox is CleanedFolder => mailbox === "Trash" || mailbox === "Spam";

/** The cleanup of a folder named as the button that started it: of a user, or of all users. */
export const cleanupTaskLabel = (t: TFunction, mailbox: CleanedFolder, forOneUser: boolean): string =>
  t(forOneUser ? `users.tasks.cleanup${mailbox}` : `commonTasks.cleanup${mailbox}All`);

/** The resend of a single unsent mail: same task type as the resend of all of them, its mail id set. */
const resentUnsentMailId = (task: TaskDetailResponse): string | undefined =>
  task.type === RESEND_UNSENT_MAILS ? stringOf(task.additionalInformation?.unsentMailId) : undefined;

/** The name of the resend of a single unsent mail, as its toast and its Tasks list row read. */
export const resendUnsentMailLabel = (t: TFunction): string => t("taskTypes.resendUnsentMail");

/**
 * The name of a task in the UI language: as its type reads, except a Trash or Spam cleanup,
 * named after the folder it cleaned, so that the cleanups of a user, of all users and of the
 * Spam folder read apart, and the resend of one unsent mail, apart from the resend of all.
 */
export function taskName(t: TFunction, task: TaskDetailResponse): string {
  const { mailbox, user } = expireOptions(task);
  if (isCleanedFolder(mailbox)) return cleanupTaskLabel(t, mailbox, !!stringOf(user));
  return resentUnsentMailId(task) ? resendUnsentMailLabel(t) : taskTypeLabel(t, task.type);
}

/** The first characters of a task ID, enough to tell tasks apart on screen. */
export const shortTaskId = (taskId: string) => taskId.slice(0, 8);

/** A collection a domain owns, which a task worked on: a team calendar, a resource, a team address book. */
export type DomainCollectionType = "team-calendar" | "resource" | "team-addressbook";

/** What a task worked on: a repository, a user, a team mailbox, a domain (or one of its collections), a mailbox, an unsent mail, an event listener group. */
export type TaskTargetInfo =
  | { kind: "repository" | "user" | "teamMailbox" | "mailbox" | "unsentMail" | "group"; value: string }
  | { kind: "domain"; value: string; calendar?: { type: DomainCollectionType; id: string } };

const stringOf = (value: unknown) => (typeof value === "string" && value ? value : undefined);

const DOMAIN_ADDRESS_BOOK_IMPORT: string = "domain-addressbook-import";

// The address books every domain has: an import into any other one is into a team address book
const DOMAIN_ADDRESS_BOOK_IDS = ["dab", "domain-members"];

// The team calendar, resource or team address book of the domain a task worked on
function domainCollection(task: TaskDetailResponse): { type: DomainCollectionType; id: string } | undefined {
  const info = task.additionalInformation ?? {};
  const calendarId = stringOf(info.calendarId);
  const type = info.calendarType;
  if (calendarId && (type === "team-calendar" || type === "resource")) return { type, id: calendarId };
  const addressBookId = stringOf(info.addressBookId);
  return task.type === DOMAIN_ADDRESS_BOOK_IMPORT && addressBookId && !DOMAIN_ADDRESS_BOOK_IDS.includes(addressBookId)
    ? { type: "team-addressbook", id: addressBookId }
    : undefined;
}

export function taskTargetInfo(task: TaskDetailResponse): TaskTargetInfo | null {
  const info = task.additionalInformation ?? {};
  const repository = stringOf(info.repositoryPath);
  if (repository) return { kind: "repository", value: repository };
  // A rename worked on the user it was started from; a user's Trash cleanup nests them in its options
  const user = stringOf(info.targetUser) ?? stringOf(info.username) ?? stringOf(info.user) ?? stringOf(info.oldUser)
    ?? stringOf(expireOptions(task).user);
  if (user) return { kind: "user", value: user };
  const teamMailbox = stringOf(info.teamMailboxAddress);
  if (teamMailbox) return { kind: "teamMailbox", value: teamMailbox };
  const domain = stringOf(info.domain);
  if (domain) {
    const calendar = domainCollection(task);
    return calendar ? { kind: "domain", value: domain, calendar } : { kind: "domain", value: domain };
  }
  const mailbox = stringOf(info.mailboxId);
  if (mailbox) return { kind: "mailbox", value: mailbox };
  const unsentMail = resentUnsentMailId(task);
  if (unsentMail) return { kind: "unsentMail", value: unsentMail };
  // The listener group whose dead-lettered events were redelivered
  const group = stringOf(info.group);
  return group ? { kind: "group", value: group } : null;
}

// "open-paas.org · team calendar": the kind of the calendar after its domain
const calendarSuffix = (t: TFunction, target: TaskTargetInfo) =>
  target.kind === "domain" && target.calendar ? ` · ${t(`tasks.targetCalendar.${target.calendar.type}`)}` : "";

const hasCalendarTarget = (task: TaskDetailResponse) => {
  const target = taskTargetInfo(task);
  return target?.kind === "domain" && !!target.calendar;
};

/** What a task worked on, as text: in headings and confirmations. */
export function taskTarget(t: TFunction, task: TaskDetailResponse): string | null {
  const target = taskTargetInfo(task);
  return target ? target.value + calendarSuffix(t, target) : null;
}

/** "Subscribe to all mailboxes — bob@example.com": the task named as the operator started it. */
export function taskHeading(t: TFunction, task: TaskDetailResponse): string {
  if (!task.type) return t("common.taskLink", { taskId: task.taskId });
  const target = taskTarget(t, task);
  const label = taskName(t, task);
  return target ? `${label} — ${target}` : label;
}

/** The cancel confirmation, naming the task and its target rather than an ID alone. */
export function cancelConfirmMessage(t: TFunction, task: TaskDetailResponse): string {
  const target = taskTarget(t, task);
  return t("tasks.cancelConfirm", {
    name: taskName(t, task),
    target: target ? t("tasks.cancelTarget", { target }) : "",
    taskId: task.taskId,
  });
}

const COLLECTION_NAMES: Record<DomainCollectionType, (domain: string, id: string) => Promise<string | undefined>> = {
  "team-calendar": async (domain, id) => {
    const found = (await getTeamCalendars(domain)).find((teamCalendar) => teamCalendar.id === id);
    return found ? found.displayName || found.name : undefined;
  },
  resource: async (domain, id) => (await getResource(domain, id)).name ?? undefined,
  "team-addressbook": async (domain, id) => (await getTeamAddressBook(domain, id))["dav:name"] || undefined,
};

// The name of the team calendar, resource or team address book a task worked on, when it can be read
function useCalendarName(domain: string, type: DomainCollectionType | undefined, id: string | undefined, enabled: boolean): string | undefined {
  const allowedTypes: Record<DomainCollectionType, boolean> = {
    "team-calendar": useIsAllowed("GET", "/domains/{domain}/team-calendars"),
    resource: useIsAllowed("GET", "/domains/{domain}/resources/{resourceId}"),
    "team-addressbook": useIsAllowed("GET", "/domains/{domain}/team-addressbooks/{addressBookId}"),
  };
  const fetchName = useCallback(
    async (): Promise<string | undefined> => (id && type ? COLLECTION_NAMES[type](domain, id) : undefined),
    [domain, type, id],
  );
  const allowed = type !== undefined && allowedTypes[type];
  // A failed read, or a calendar removed since, leaves the target without a name
  const { data } = useFetchData(enabled && id && allowed ? fetchName : null);
  return data ?? undefined;
}

// The dead-lettered events of a listener group
const DeadLetterGroupLink = ({ group }: { group: string }) => (
  <Link to={`/event-dead-letter/group/${encodeURIComponent(group)}?page=1`} className="text-blue-600 hover:underline">{group}</Link>
);

/**
 * The target of a task, linked to its page: a user, a domain, a resource. `withName` also reads
 * the name of the team calendar, resource or team address book, on the task page and in its dialog, not in the list.
 */
export function TaskTarget({ task, withName = false }: { task: TaskDetailResponse; withName?: boolean }) {
  const { t } = useTranslation();
  const target = taskTargetInfo(task);
  const calendar = target?.kind === "domain" ? target.calendar : undefined;
  const name = useCalendarName(target?.value ?? "", calendar?.type, calendar?.id, withName);
  // A domain administrator has no domain page: their own domain reads as text
  const isDomainAdmin = !!useDomain();
  if (!target) return null;
  if (target.kind === "user") return <UserLink address={target.value} />;
  if (target.kind === "teamMailbox") return <TeamMailboxLinks addresses={[target.value]} />;
  if (target.kind === "unsentMail") return <UnsentMailLink id={target.value} />;
  if (target.kind === "group") return <DeadLetterGroupLink group={target.value} />;
  if (target.kind !== "domain") return <>{target.value}</>;
  const domainPage = `/domains/domain/${encodeURIComponent(target.value)}`;
  return (
    <>
      {isDomainAdmin ? target.value : <Link to={domainPage} className="text-blue-600 hover:underline">{target.value}</Link>}
      {calendar && (
        <>
          {" · "}
          {calendar.type === "resource"
            ? <Link to={`${domainPage}/resource/${encodeURIComponent(calendar.id)}`} className="text-blue-600 hover:underline">{t("tasks.targetCalendar.resource")}</Link>
            : t(`tasks.targetCalendar.${calendar.type}`)}
          {name && ` ${name}`}
        </>
      )}
    </>
  );
}

export function StatusPill({ status }: { status: TaskStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-block w-fit px-2 py-0.5 rounded-full text-xs ${STATUS_COLORS[status] || "bg-gray-100 text-gray-600"}`}>
      {statusLabel(t, status)}
    </span>
  );
}

// The page of a team mailbox, from its address: sales@acme.com is the team mailbox sales of acme.com
const teamMailboxPage = (address: string): string | null => {
  const at = address.lastIndexOf("@");
  return at > 0 && at < address.length - 1
    ? `/domains/domain/${encodeURIComponent(address.slice(at + 1))}/team-mailbox/${encodeURIComponent(address.slice(0, at))}`
    : null;
};

// The page of an unsent mail; a mail resent since is gone, and its page says so
const UnsentMailLink = ({ id }: { id: string }) => (
  <Link to={`/unsent-mails/mail/${encodeURIComponent(id)}`} className="text-blue-600 hover:underline">{id}</Link>
);

/** Team mailboxes, each linked to its page; a dash when there is none. */
function TeamMailboxLinks({ addresses, children }: { addresses: string[]; children?: React.ReactNode }) {
  if (addresses.length === 0) return <span>—</span>;
  return (
    <span className="min-w-0 break-words">
      {addresses.map((address, index) => {
        const page = teamMailboxPage(address);
        return (
          <Fragment key={address}>
            {index > 0 && ", "}
            {page ? <Link to={page} className="text-blue-600 hover:underline">{address}</Link> : address}
          </Fragment>
        );
      })}
      {children}
    </span>
  );
}

/** A failed mail usage report without failed mailbox: it most likely never reached RabbitMQ. */
const isMailUsageReportUnstarted = (task: TaskDetailResponse, key: string, value: unknown) =>
  task.type === MAIL_USAGE_REPORT && task.status === TaskStatus.FAILED && key === "failedMailboxes" && value === 0;

/** The team mailboxes a purge could not delete; the next run retries them. */
function FailedTeamMailboxes({ addresses }: { addresses: unknown[] }) {
  const { t } = useTranslation();
  return (
    <TeamMailboxLinks addresses={addresses.map(String)}>
      <span className="block text-xs text-muted-foreground">{t("tasks.info.failedTeamMailboxesRetried")}</span>
    </TeamMailboxLinks>
  );
}

// A value naming team mailboxes, linked to their pages: the address of a vault restore, the
// quota roots a team mailbox quota recomputation could not recompute
function teamMailboxesOf(task: TaskDetailResponse, key: string, value: unknown): string[] | null {
  if (key === "teamMailboxAddress" && typeof value === "string") return [value];
  if (task.type === RECOMPUTE_TEAM_MAILBOX_QUOTAS && key === "failedQuotaRoots" && Array.isArray(value)) {
    return value.map(String).map(teamMailboxOfQuotaRoot);
  }
  return null;
}

function DetailValue({ task, name, value }: { task: TaskDetailResponse; name: string; value: unknown }) {
  const { t } = useTranslation();
  const teamMailboxes = teamMailboxesOf(task, name, value);
  if (teamMailboxes) return <TeamMailboxLinks addresses={teamMailboxes} />;
  if (isDateDetail(task, name) && typeof value === "string") return <span className="min-w-0 break-words">{formatDate(value)}</span>;
  if (name === "calendarType" && typeof value === "string" && CALENDAR_TYPE_KEYS[value]) {
    return <span className="min-w-0 break-words">{t(CALENDAR_TYPE_KEYS[value])}</span>;
  }
  if (USER_KEYS.has(name) && typeof value === "string") return <span className="min-w-0"><UserLink address={value} /></span>;
  if (name === "failedTeamMailboxes" && Array.isArray(value)) return <FailedTeamMailboxes addresses={value} />;
  if (isMailUsageReportUnstarted(task, name, value)) {
    return (
      <span className="min-w-0 break-words">
        {detailText(t, value)}
        <span className="block text-xs text-muted-foreground">{t("tasks.info.mailUsageReportFailedHint")}</span>
      </span>
    );
  }
  if (name === "unsentMailId" && typeof value === "string") return <span className="min-w-0 break-words"><UnsentMailLink id={value} /></span>;
  if (name === "group" && typeof value === "string" && value) return <span className="min-w-0 break-words"><DeadLetterGroupLink group={value} /></span>;
  return <span className="min-w-0 break-words">{detailText(t, value)}</span>;
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <>
    <span className="text-gray-500 font-medium">{label}</span>
    <span className="min-w-0 break-words">{children}</span>
  </>
);

/** Status, type, dates, duration and where the task ran. */
export function TaskSummary({ task }: { task: TaskDetailResponse }) {
  const { t } = useTranslation();
  const took = duration(task);
  const failureNote = failureNoteKey(task);
  return (
    <div className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      <Row label={t("tasks.status")}><StatusPill status={task.status} /></Row>
      <Row label={t("tasks.type")}>
        {taskName(t, task)}
        <span className="ml-2 font-mono text-xs text-gray-500">{task.type}</span>
      </Row>
      {/* The team calendar or resource a calendar task worked on, by its name; other targets are in the details */}
      {hasCalendarTarget(task) && <Row label={t("tasks.target")}><TaskTarget task={task} withName /></Row>}
      <Row label={t("tasks.submitted")}>{formatDate(task.submitDate)}</Row>
      <Row label={t("tasks.started")}>{formatDate(task.startedDate)}</Row>
      {task.failedDate ? (
        <Row label={t("tasks.failedAt")}>
          {formatDate(task.failedDate)}
          {failureNote && <span className="block text-xs text-muted-foreground">{t(failureNote)}</span>}
        </Row>
      )
        : task.canceledDate ? <Row label={t("tasks.cancelledAt")}>{formatDate(task.canceledDate)}</Row>
        : <Row label={t("tasks.completed")}>{formatDate(task.completedDate)}</Row>}
      {took !== null && <Row label={t("tasks.duration")}>{formatDuration(t, took)}</Row>}
      {task.executedOn && <Row label={t("tasks.executedOn")}>{task.executedOn}</Row>}
      {task.submittedFrom && <Row label={t("tasks.submittedFrom")}>{task.submittedFrom}</Row>}
    </div>
  );
}

/** additionalInformation as labelled values, then the raw JSON on demand. */
export function TaskDetails({ task, raw }: { task: TaskDetailResponse; raw: unknown }) {
  const { t } = useTranslation();
  const entries = detailEntries(task);
  return (
    <div className="space-y-3">
      {entries.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-2">{t("tasks.details")}</h2>
          <div className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
            {entries.map(([key, value]) => {
              const labelKey = detailLabelKey(task, key);
              return (
                <Fragment key={key}>
                  <span className="text-gray-500 font-medium">{labelKey ? t(labelKey) : key}</span>
                  <DetailValue task={task} name={key} value={value} />
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">{t("tasks.rawJson")}</summary>
        <pre className="mt-2 text-xs bg-gray-50 p-3 rounded overflow-x-auto">{JSON.stringify(raw, null, 2)}</pre>
      </details>
    </div>
  );
}
