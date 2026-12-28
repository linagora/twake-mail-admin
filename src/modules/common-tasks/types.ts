export enum ReIndexMode {
  REBUILD_ALL = 'rebuildAll',
  FIX_OUTDATED = 'fixOutdated',
};

export enum Task {
  REINDEX = 'reIndex',
  SOLVE_INCONSISTENCIES = 'SolveInconsistencies',
  RECOMPUTE_MAILBOX_COUNTERS = 'RecomputeMailboxCounters',
  RECOMPUTE_CURRENT_QUOTAS = 'RecomputeCurrentQuotas',
  CONTACT_INDEXING = 'ContactIndexing',
};

export enum TaskKey {
  REINDEX = 'full-reindexing',
  FIX_MAILBOX_INCONSISTENCIES = 'solve-mailbox-inconsistencies',
  FIX_MESSAGE_INCONSISTENCIES = 'solve-message-inconsistencies',
  RECOMPUTE_MAILBOX_COUNTERS = 'recompute-mailbox-counters',
  RECOMPUTE_MAILBOX_QUOTA = 'recompute-current-quotas',
  FIX_MAPPING_DENORMALIZATION = 'cassandra-mappings-solve-inconsistencies',
  CLEANUP_JMAP_UPLOADS = 'UploadRepositoryCleanupTask',
  BLOB_GARBAGE_COLLECTION = 'BlobGCTask',
  CONTACT_INDEXING = 'ContactIndexing',
  PURGE_DELETED_MESSAGES = 'DeletedMessageVaultDeleteExpiredMessagesTask',
  POPULATE_EMAIL_QUERY_VIEW = 'PopulateEmailQueryViewTask',
  // Twake Space extension of TMail
  TWAKE_SPACE_PURGE = 'twake-space-purge',
  TWAKE_SPACE_REINDEX = 'twake-space-reindex',
  // Mail usage module of TMail: reports every mailbox usage to the Twake Workplace quota service
  MAIL_USAGE_REPORT = 'mail-usage-report',
  // Rspamd extension of James (third-party/rspamd): trains the spam classifier from the mailboxes
  RSPAMD_REPORT_SPAM = 'FeedSpamToRspamdTask',
  RSPAMD_REPORT_HAM = 'FeedHamToRspamdTask',
  // Calendar-specific tasks
  IMPORT_LDAP_USERS = 'importFromLDAP',
  DOMAIN_MEMBER_SYNC = 'domainMemberSync',
  ADD_MISSING_FIELDS = 'addMissingFields',
  CALENDAR_EVENT_REINDEX = 'calendarEventReindex',
  ALARM_RESCHEDULING = 'alarmRescheduling',
  CALENDAR_EVENT_ARCHIVAL = 'calendarEventArchival',
  CLEAR_DOMAIN_MEMBERS_CONTACTS = 'clear-domain-members-contacts-dav',
  REPUBLISH_COMMON_CONTACTS = 'republish-common-contacts',
  PRUNE_SYNC_CHANGES = 'prune-sync-changes',
  CONTACT_AUTOCOMPLETE_REINDEX = 'reindex-contact-autocomplete',
};

export type TaskRequest = {
  task: Task.REINDEX | Task.SOLVE_INCONSISTENCIES | Task.RECOMPUTE_MAILBOX_COUNTERS | Task.RECOMPUTE_CURRENT_QUOTAS | Task.CONTACT_INDEXING;
  mode?: ReIndexMode.REBUILD_ALL | ReIndexMode.FIX_OUTDATED;
};

export type AdditionalParams = {
  messagesPerSecond?: string;
  trustMessageProjection?: boolean;
  maxIterations?: string;
  autoMerge?: boolean;
  usersPerSecond?: string;
  quotaComponent?: string;
  associatedProbability?: string;
  expectedBlobCount?: string;
  // Calendar-specific params
  ignoredDomains?: string;
  ldapFilter?: string;
  eventsPerSecond?: string;
  createdBefore?: string;
  lastModifiedBefore?: string;
  masterDtStartBefore?: string;
  isRejected?: string;
  isNotRecurring?: string;
  contactsPerSecond?: string;
  scope?: string;
  // Rspamd spam and ham reports
  period?: string;
  samplingProbability?: string;
  classifiedAsSpam?: string;
  rspamdTimeout?: string;
}

export type TaskProps = {
  nameKey: string;
  taskKey: TaskKey;
  mode?: ReIndexMode;
  command: string;
  doc: string;
  params?: TaskParam[];
  allowanceCheck?: { verb: import("@/lib/proxy-resolver").HttpVerb; pattern: string };
  risk?: import("@/components/custom/run-task-button").TaskRisk;
  // Irreversible task: what it deletes, and the word to type before it can run.
  consequenceKey?: string;
  // Heading of Common Tasks the task is listed under
  group?: TaskGroup;
  typeToConfirmKey?: string;
  // Optional backend extension: a 404 tells the operator it is not installed, not a raw error
  unavailableKey?: string;
  // The statuses meaning the extension is missing, 404 unless told otherwise
  unavailableStatuses?: readonly number[];
}

export type TaskGroup = "search" | "consistency" | "cleanup" | "server" | "directory";

// One line saying when to use a task and what it costs, next to its name
export const taskDescriptionKey = (nameKey: string) => nameKey.replace(/^commonTasks\./, "commonTasks.desc.");

export enum TaskStatus {
  COMPLETED = 'completed',
  WAITING = 'waiting',
  IN_PROGRESS = 'inProgress',
  CANCEL_REQUESTED = 'canceledRequested',
  CANCELLED = 'canceled',
  FAILED = 'failed',
};

export type TaskDetailResponse = {
  submitDate: string;
  startedDate: string;
  completedDate: string;
  canceledDate?: string;
  failedDate?: string;
  taskId: string;
  additionalInformation: any;
  status: TaskStatus;
  type: TaskKey;
  executedOn: string;
  submittedFrom?: string;
  cancelledFrom?: string;
}

export type RunTaskResponse = {
  taskId: string;
}

export interface TaskParam {
  key: string;
  defaultValue?: string | boolean;
  type: "input" | "checkbox" | "select" | "duration";
  values?: string[];
  // Values offered while typing in an "input" field, which still accepts any other value.
  suggestions?: string[];
  // Label and help are looked up by key in PARAM_DESCRIPTIONS (param-descriptions.ts);
  // these override them for a dialog where the parameter means something else.
  labelKey?: string;
  helpKey?: string;
  // Almost every WebAdmin task parameter has a server default: optional unless told
  // otherwise. A required one (optional: false) is labelled with "*".
  optional?: boolean;
  // Rarely needed: shown in a closed "Advanced options" section.
  advanced?: boolean;
  // A checkbox WebAdmin reads by presence: sent and previewed bare (`&force`), not `force=true`.
  flag?: boolean;
  // How the typed value is checked before it can be sent; see paramValidation for the defaults.
  validation?: import("./param-validation").ParamValidation;
}

export interface CommonTask {
  name: string;
  taskKey: string;
  command: string;
  params?: TaskParam[];
  doc?: string;
}