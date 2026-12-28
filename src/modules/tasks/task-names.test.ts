// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import { cancelConfirmMessage, shortTaskId, TASK_TYPE_LABEL_KEYS, taskHeading, taskName, taskTargetInfo, taskTypeLabel } from "./task-summary";
import en from "@/i18n/locales/en.json";
import { TaskDetailResponse } from "@/modules/common-tasks/types";

// Returns the key and its options, to see what is said
const t = ((key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key)) as unknown as TFunction;
const task = (type: string, additionalInformation: Record<string, unknown> = {}) =>
  ({ taskId: "58ae73fa-5585-417c-b320-1c19667b4743", type, status: "inProgress", additionalInformation }) as unknown as TaskDetailResponse;

describe("task names", () => {
  it("names a known type as the button that starts it, an unknown one as WebAdmin does", () => {
    expect(taskTypeLabel(t, "SubscribeAllTask")).toBe("users.tasks.subscribeAll");
    expect(taskTypeLabel(t, "recompute-mailbox-counters")).toBe("commonTasks.recomputeMailboxCounters");
    expect(taskTypeLabel(t, "brand-new-task")).toBe("brand-new-task");
  });

  it("gives both versions of populate email query view the same name", () => {
    const names = ["PopulateEmailQueryViewTask", "PopulateEmailQueryViewTask-v2"].map((type) => ({
      label: taskTypeLabel(t, type),
      name: taskName(t, task(type)),
      heading: taskHeading(t, task(type)),
      cancel: cancelConfirmMessage(t, task(type)),
    }));
    expect(names[1]).toEqual(names[0]);
    expect(names[1].label).toBe("commonTasks.populateEmailQueryView");
    expect(JSON.stringify(names[1])).not.toContain("-v2");
  });

  it("has an English name for every type it knows", () => {
    const lookup = (key: string) => key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);
    const missing = Object.entries(TASK_TYPE_LABEL_KEYS).filter(([, key]) => typeof lookup(key) !== "string");
    expect(missing).toEqual([]);
  });

  // The types WebAdmin reported for each task started from the console, in the QA stacks
  it.each([
    // Mail
    "full-reindexing", "solve-message-inconsistencies", "recompute-mailbox-counters", "recompute-current-quotas",
    "cassandra-mappings-solve-inconsistencies", "UploadRepositoryCleanupTask", "ContactIndexing", "PopulateEmailQueryViewTask",
    "tmail-deleted-messages-blob-store-based-garbage-collection", "ExpireMailboxTask", "tasks-cleanup",
    "user-reindexing", "SubscribeAllTask", "RecomputeUserFastViewProjectionItemsTask", "deleted-messages-restore",
    "UsernameChangeTask", "DeleteUserDataTask", "UserDataTieringTask", "UserTemplatesProvisionTask", "ClearMailboxContentTask",
    "DomainTemplatesProvisionTask", "DeleteUsersDataOfDomainTask",
    "reprocessing-all", "clear-mail-repository", "event-dead-letters-redeliver-group",
    "twake-space-purge", "twake-space-reindex", "mail-usage-report",
    "FeedSpamToRspamdTask", "FeedHamToRspamdTask",
    "team-mailbox-deleted-messages-restore", "recompute-quota-team-mailboxes",
    // Calendar
    "reindex-calendar-events", "schedule-alarms", "add-missing-fields", "calendar-archival", "calendar-import",
    "addressbook-import", "domain-calendar-import", "resend-unsent-mails", "delete-unsent-mails",
    "purge-unsent-mails", "prune-sync-changes", "reindex-contact-autocomplete",
  ])("names %s", (type) => {
    expect(taskTypeLabel(t, type)).not.toBe(type);
  });

  it.each(["PopulateEmailQueryViewTask", "PopulateEmailQueryViewTaskV2", "PopulateEmailQueryViewTask-v2"])(
    "names %s as the populate email query view",
    (type) => {
      expect(taskTypeLabel(t, type)).toBe("commonTasks.populateEmailQueryView");
      expect(taskHeading(t, task(type))).toBe("commonTasks.populateEmailQueryView");
      expect(cancelConfirmMessage(t, task(type))).toContain('"name":"commonTasks.populateEmailQueryView"');
    }
  );

  it("heads a task with its name and its target", () => {
    expect(taskHeading(t, task("SubscribeAllTask", { username: "bob@example.com" }))).toBe("users.tasks.subscribeAll — bob@example.com");
    expect(taskHeading(t, task("BlobGCTask"))).toBe("commonTasks.blobGarbageCollection");
  });

  it("names the task and its target before cancelling it", () => {
    const message = cancelConfirmMessage(t, task("user-reindexing", { username: "bob@example.com" }));
    expect(message).toContain('"name":"users.tasks.reindexAll"');
    expect(message).toContain("tasks.cancelTarget");
    expect(message).toContain("58ae73fa-5585-417c-b320-1c19667b4743");
  });

  it("shortens a task ID to its first 8 characters", () => {
    expect(shortTaskId("58ae73fa-5585-417c-b320-1c19667b4743")).toBe("58ae73fa");
  });
});

describe("task targets", () => {
  it("reads the user of a calendar archival and the calendar of an import", () => {
    expect(taskHeading(t, task("calendar-archival", { targetUser: "alice@open-paas.org" }))).toBe("commonTasks.calendarEventArchival — alice@open-paas.org");
    expect(taskTargetInfo(task("domain-calendar-import", { domain: "open-paas.org", calendarType: "team-calendar", calendarId: "6adc" })))
      .toEqual({ kind: "domain", value: "open-paas.org", calendar: { type: "team-calendar", id: "6adc" } });
    expect(taskHeading(t, task("domain-calendar-import", { domain: "open-paas.org", calendarType: "resource", calendarId: "r1" })))
      .toBe("users.calendars.importTitle — open-paas.org · tasks.targetCalendar.resource");
  });

  it("reads the team address book of a domain address book import, not the address books every domain has", () => {
    expect(taskTargetInfo(task("domain-addressbook-import", { domain: "open-paas.org", addressBookId: "507f1f77" })))
      .toEqual({ kind: "domain", value: "open-paas.org", calendar: { type: "team-addressbook", id: "507f1f77" } });
    expect(taskHeading(t, task("domain-addressbook-import", { domain: "open-paas.org", addressBookId: "507f1f77" })))
      .toBe("users.addressBooks.importTitle — open-paas.org · tasks.targetCalendar.team-addressbook");
    expect(taskTargetInfo(task("domain-addressbook-import", { domain: "open-paas.org", addressBookId: "dab" })))
      .toEqual({ kind: "domain", value: "open-paas.org" });
  });

  it("keeps the mail targets", () => {
    expect(taskTargetInfo(task("x", { repositoryPath: "var/mail/error", username: "bob@example.com" }))).toEqual({ kind: "repository", value: "var/mail/error" });
    expect(taskTargetInfo(task("x", { mailboxId: "42" }))).toEqual({ kind: "mailbox", value: "42" });
  });

  it("reads the domain of a team mailbox quota recomputation", () => {
    expect(taskHeading(t, task("recompute-quota-team-mailboxes", { domain: "acme.com" })))
      .toBe("taskTypes.recomputeTeamMailboxQuotas — acme.com");
  });

  it("names a team mailbox vault restore apart from a user one, after its team mailbox", () => {
    const restore = task("team-mailbox-deleted-messages-restore", { teamMailboxAddress: "sales@example.com", successfulRestoreCount: 3 });
    expect(taskTargetInfo(restore)).toEqual({ kind: "teamMailbox", value: "sales@example.com" });
    expect(taskHeading(t, restore)).toBe("taskTypes.teamMailboxRestoreDeleted — sales@example.com");
    expect(taskTypeLabel(t, "deleted-messages-restore")).toBe("users.tasks.restoreDeleted");
  });

  it("names a Trash or Spam cleanup after its folder, and its user from its options", () => {
    const expire = (runningOptions: Record<string, unknown>) =>
      task("ExpireMailboxTask", { mailboxesExpired: 0, messagesDeleted: 0, runningOptions });
    const ofBob = expire({ usersPerSecond: 1, mailbox: "Trash", useSavedDate: true, user: "bob@example.com", olderThan: "5d" });
    expect(taskTargetInfo(ofBob)).toEqual({ kind: "user", value: "bob@example.com" });
    expect(taskHeading(t, ofBob)).toBe("users.tasks.cleanupTrash — bob@example.com");
    expect(taskHeading(t, expire({ mailbox: "Trash", user: null, olderThan: "5d" }))).toBe("commonTasks.cleanupTrashAll");
    expect(taskName(t, expire({ mailbox: "Spam", user: null }))).toBe("commonTasks.cleanupSpamAll");
    expect(taskName(t, expire({ mailbox: "Archive", user: null }))).toBe("taskTypes.expireMailbox");
  });

  it("names the resend of one unsent mail apart from the resend of all, after its mail", () => {
    const resendOne = task("resend-unsent-mails", { sentCount: 0, failedCount: 1, unsentMailId: "qa-mail-1", sender: null });
    expect(taskName(t, resendOne)).toBe("taskTypes.resendUnsentMail");
    expect(taskTargetInfo(resendOne)).toEqual({ kind: "unsentMail", value: "qa-mail-1" });
    expect(taskHeading(t, resendOne)).toBe("taskTypes.resendUnsentMail — qa-mail-1");
    const resendAll = task("resend-unsent-mails", { sentCount: 3, failedCount: 0, unsentMailId: null, sender: "alice@example.com" });
    expect(taskHeading(t, resendAll)).toBe("unsentMails.resendAllTitle");
    expect(taskName(t, task("delete-unsent-mails", { deletedCount: 2, unsentMailId: "x" }))).toBe("unsentMails.deleteAllTitle");
    expect(taskName(t, task("purge-unsent-mails", { deletedCount: 2, failedCount: 0 }))).toBe("unsentMails.purgeTitle");
  });

  it("names a rename after the user it was started from", () => {
    expect(taskTargetInfo(task("UsernameChangeTask", { oldUser: "bob@example.com", newUser: "robert@example.com" })))
      .toEqual({ kind: "user", value: "bob@example.com" });
  });
});
