// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { TaskDetailResponse } from "@/modules/common-tasks/types";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/use-managed-domains", () => ({ useManagedDomains: () => new Set(["example.com", "open-paas.org"]) }));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/modules/domains/api-client", () => ({
  getTeamCalendars: async () => [{ id: "6adc", name: "ux-audit-2", displayName: "UX Audit Support Team" }],
  getResource: async () => ({ id: "r1", name: "ux-audit-1 Room" }),
  getTeamAddressBook: async () => ({ "dav:name": "Partners" }),
}));

import { formatDate, TaskDetails, TaskSummary, TaskTarget, taskTarget } from "./task-summary";

const renderDetails = (additionalInformation: Record<string, unknown>) => {
  const task = { taskId: "t1", type: "x", status: "completed", additionalInformation } as unknown as TaskDetailResponse;
  const { container } = render(<MemoryRouter><TaskDetails task={task} raw={task} /></MemoryRouter>);
  return container.querySelector(".grid")!;
};

const renderTaskOfType = (type: string, additionalInformation: Record<string, unknown>) => {
  const task = { taskId: "t1", type, status: "completed", additionalInformation } as unknown as TaskDetailResponse;
  const { container } = render(<MemoryRouter><TaskDetails task={task} raw={task} /></MemoryRouter>);
  return container.querySelector(".grid")!;
};

afterEach(cleanup);

describe("task details", () => {
  it("names the team mailbox a vault restore worked on, linked to its page, with its counters", () => {
    const grid = renderTaskOfType("team-mailbox-deleted-messages-restore", {
      type: "team-mailbox-deleted-messages-restore",
      teamMailboxAddress: "sales@acme.com",
      successfulRestoreCount: 12,
      errorRestoreCount: 1,
    });
    expect(grid.textContent).toContain("tasks.info.teamMailbox");
    expect(grid.textContent).toContain("tasks.info.restoredCount12");
    expect(grid.textContent).toContain("tasks.info.failedRestoreCount1");
    expect(grid.textContent).not.toContain("teamMailboxAddress");
    expect(screen.getByRole("link", { name: "sales@acme.com" }).getAttribute("href")).toBe("/domains/domain/acme.com/team-mailbox/sales");
  });

  it("counts team mailboxes, not users, in a team mailbox quota recomputation", () => {
    const grid = renderTaskOfType("recompute-quota-team-mailboxes", {
      type: "recompute-quota-team-mailboxes",
      domain: "acme.com",
      processedQuotaRoots: 3,
      failedQuotaRoots: ["#TeamMailbox&sales@acme.com@acme.com"],
    });
    expect(grid.textContent).toContain("tasks.info.domainacme.com");
    expect(grid.textContent).toContain("tasks.info.processedTeamMailboxes3");
    expect(grid.textContent).toContain("tasks.info.failedTeamMailboxes");
    expect(grid.textContent).not.toContain("tasks.info.failedUsers");
    expect(grid.textContent).not.toContain("#TeamMailbox");
    expect(screen.getByRole("link", { name: "sales@acme.com" }).getAttribute("href")).toBe("/domains/domain/acme.com/team-mailbox/sales");
  });

  it("labels the counters of the tasks the console starts, without repeating the type", () => {
    const grid = renderDetails({
      type: "recompute-current-quotas",
      processedQuotaRoots: 66,
      failedQuotaRoots: [],
      runningOptions: { usersPerSecond: 1, quotaComponents: [] },
      recomputeSingleQuotaComponentResults: [{ quotaComponent: "MAILBOX" }],
    });
    expect(grid.textContent).toContain("tasks.info.processedUserCount66");
    expect(grid.textContent).toContain("tasks.info.failedUsers—");
    expect(grid.textContent).not.toContain("recompute-current-quotas");
    expect(grid.textContent).not.toContain("runningOptions");
    expect(grid.textContent).not.toContain("recomputeSingleQuotaComponentResults");
  });

  it("leaves an empty unlabelled list to the raw JSON while a quota recomputation runs", () => {
    const grid = renderDetails({
      type: "recompute-current-quotas",
      processedQuotaRoots: 0,
      failedQuotaRoots: [],
      runningOptions: { usersPerSecond: 1, quotaComponents: [] },
      recomputeSingleQuotaComponentResults: [],
    });
    expect(grid.textContent).toContain("tasks.info.processedUserCount0");
    expect(grid.textContent).toContain("tasks.info.failedUsers—");
    expect(grid.textContent).not.toContain("recomputeSingleQuotaComponentResults");
  });

  it("shows a non-empty unlabelled list of names", () => {
    const grid = renderDetails({ type: "x", someNames: ["a", "b"] });
    expect(grid.textContent).toContain("someNames");
  });

  it("labels the counters of a Twake Space purge and links the team mailboxes it could not delete", () => {
    const grid = renderDetails({
      type: "twake-space-purge",
      timestamp: "2026-10-09T08:00:00Z",
      deletedTeamMailboxes: 2,
      failedTeamMailboxes: ["sales@acme.com", "ops@acme.com"],
    });
    expect(grid.textContent).toContain("tasks.info.deletedTeamMailboxes2");
    expect(grid.textContent).toContain("tasks.info.failedTeamMailboxes");
    expect(grid.textContent).toContain("tasks.info.failedTeamMailboxesRetried");
    expect(screen.getByRole("link", { name: "sales@acme.com" }).getAttribute("href")).toBe("/domains/domain/acme.com/team-mailbox/sales");
    expect(screen.getByRole("link", { name: "ops@acme.com" }).getAttribute("href")).toBe("/domains/domain/acme.com/team-mailbox/ops");
  });

  it("labels the counters of a team mailbox vault restore and links its team mailbox", () => {
    const grid = renderDetails({
      type: "team-mailbox-deleted-messages-restore",
      teamMailboxAddress: "sales@acme.com",
      successfulRestoreCount: 12,
      errorRestoreCount: 0,
    });
    expect(grid.textContent).toContain("tasks.info.teamMailbox");
    expect(grid.textContent).toContain("tasks.info.restoredCount12");
    expect(grid.textContent).toContain("tasks.info.failedRestoreCount0");
    expect(grid.textContent).not.toContain("teamMailboxAddress");
    expect(screen.getByRole("link", { name: "sales@acme.com" }).getAttribute("href")).toBe("/domains/domain/acme.com/team-mailbox/sales");
  });

  it("shows a dash, without the retry hint, when the purge deleted every team mailbox", () => {
    const grid = renderDetails({ type: "twake-space-purge", deletedTeamMailboxes: 2, failedTeamMailboxes: [] });
    expect(grid.textContent).toContain("tasks.info.failedTeamMailboxes—");
    expect(grid.textContent).not.toContain("tasks.info.failedTeamMailboxesRetried");
  });

  it("labels the counter of a Twake Space reindex", () => {
    const grid = renderDetails({ type: "twake-space-reindex", timestamp: "2026-10-09T08:00:00Z", indexedSpaces: 12 });
    expect(grid.textContent).toContain("tasks.info.indexedSpaces12");
  });

  describe("mail usage report", () => {
    const renderReport = (status: string, failedMailboxes: number) => {
      const task = {
        taskId: "t1",
        type: "mail-usage-report",
        status,
        additionalInformation: { type: "mail-usage-report", timestamp: "2026-12-10T08:00:00Z", reportedMailboxes: 1250, failedMailboxes },
      } as unknown as TaskDetailResponse;
      const { container } = render(<MemoryRouter><TaskDetails task={task} raw={task} /></MemoryRouter>);
      return container.querySelector(".grid")!;
    };

    it("labels its counters and formats its timestamp", () => {
      const grid = renderReport("completed", 0);
      expect(grid.textContent).toContain("tasks.info.reportedMailboxes1250");
      expect(grid.textContent).toContain("tasks.info.failedMailboxes0");
      expect(grid.textContent).toContain(`tasks.info.timestamp${formatDate("2026-12-10T08:00:00Z")}`);
      expect(grid.textContent).not.toContain("tasks.info.mailUsageReportFailedHint");
    });

    it("hints that RabbitMQ was unreachable when it failed without failed mailbox", () => {
      expect(renderReport("failed", 0).textContent).toContain("tasks.info.mailUsageReportFailedHint");
    });

    it("gives no RabbitMQ hint when mailboxes failed", () => {
      expect(renderReport("failed", 3).textContent).not.toContain("tasks.info.mailUsageReportFailedHint");
    });
  });

  it.each(["PopulateEmailQueryViewTaskV2", "PopulateEmailQueryViewTask-v2", "PopulateEmailQueryViewTask"])("labels the mailbox counters of a populate email query view reporting %s", (type) => {
    const grid = renderDetails({
      type,
      timestamp: "2026-10-09T08:00:00Z",
      processedMailboxCount: 12,
      failedMailboxCount: 1,
      processedMessageCount: 340,
      failedMessageCount: 2,
      runningOptions: { messagesPerSecond: 50 },
    });
    expect(grid.textContent).toContain("tasks.info.processedMailboxes12");
    expect(grid.textContent).toContain("tasks.info.failedMailboxes1");
    expect(grid.textContent).toContain("tasks.info.processedMessageCount340");
    expect(grid.textContent).toContain("tasks.info.failedMessageCount2");
    expect(grid.textContent).not.toContain("MailboxCount");
    expect(grid.textContent).not.toContain(type);
  });

  it("labels the user counters of a populate email query view from an older backend", () => {
    const grid = renderDetails({
      type: "PopulateEmailQueryViewTask",
      processedUserCount: 3,
      failedUserCount: 0,
      processedMessageCount: 340,
      failedMessageCount: 0,
      runningOptions: { messagesPerSecond: 50 },
    });
    expect(grid.textContent).toContain("tasks.info.processedUserCount3");
    expect(grid.textContent).toContain("tasks.info.failedUsers0");
    expect(grid.textContent).not.toContain("failedUserCount");
  });

  it("shows the user, folder and age of a Trash cleanup before its counters", () => {
    const task = {
      taskId: "t1", type: "ExpireMailboxTask", status: "completed",
      additionalInformation: {
        type: "ExpireMailboxTask", mailboxesExpired: 0, mailboxesFailed: 0, mailboxesProcessed: 0, messagesDeleted: 0,
        runningOptions: { usersPerSecond: 1, mailbox: "Trash", useSavedDate: true, user: "bob@example.com", byExpiresHeader: false, olderThan: "5d" },
      },
    } as unknown as TaskDetailResponse;
    const { container } = render(<MemoryRouter><TaskDetails task={task} raw={task} /></MemoryRouter>);
    const text = container.querySelector(".grid")!.textContent;
    expect(text).toMatch(/^tasks\.info\.usernamebob@example\.comtasks\.info\.folderTrashtasks\.info\.olderThan5d/);
    expect(text).toContain("tasks.info.messagesDeleted0");
    expect(screen.getByRole("link", { name: "bob@example.com" }).getAttribute("href")).toBe("/users/user/bob%40example.com");
  });

  it("labels the old and new usernames of a user rename", () => {
    const grid = renderDetails({
      type: "UsernameChangeTask",
      oldUser: "qa-ren1@example.com",
      newUser: "qa-ren2@example.com",
      status: { A: "DONE" },
      fromStep: null,
    });
    expect(grid.textContent).toContain("tasks.info.oldUserqa-ren1@example.com");
    expect(grid.textContent).toContain("tasks.info.newUserqa-ren2@example.com");
  });

  it("labels the failed mailboxes of a reindexing", () => {
    const grid = renderDetails({
      type: "user-reindexing",
      username: "bob@example.com",
      successfullyReprocessedMailCount: 2,
      failedReprocessedMailCount: 0,
      messageFailures: {},
      mailboxFailures: [],
    });
    expect(grid.textContent).toContain("tasks.info.failedMailboxes—");
    expect(grid.textContent).not.toContain("mailboxFailures");
  });

  it("leaves the nested values to the raw JSON", () => {
    renderDetails({ runningOptions: { user: null } });
    expect(screen.getByText("tasks.rawJson")).not.toBeNull();
    expect(document.querySelector("details pre")!.textContent).toContain("runningOptions");
  });
});

describe("task summary: what a calendar task worked on", () => {
  const summary = (additionalInformation: Record<string, unknown>) => {
    const task = { taskId: "t1", type: "domain-calendar-import", status: "completed", additionalInformation } as unknown as TaskDetailResponse;
    render(<MemoryRouter><TaskSummary task={task} /></MemoryRouter>);
  };

  it("names the team calendar and links its domain", async () => {
    summary({ domain: "open-paas.org", calendarType: "team-calendar", calendarId: "6adc" });
    expect(await screen.findByText(/UX Audit Support Team/)).not.toBeNull();
    expect(screen.getByRole("link", { name: "open-paas.org" }).getAttribute("href")).toBe("/domains/domain/open-paas.org");
  });

  it("links a resource to its page", async () => {
    summary({ domain: "open-paas.org", calendarType: "resource", calendarId: "r1" });
    expect(screen.getByRole("link", { name: "tasks.targetCalendar.resource" }).getAttribute("href")).toBe("/domains/domain/open-paas.org/resource/r1");
    expect(await screen.findByText(/ux-audit-1 Room/)).not.toBeNull();
  });

  it("names the team address book a domain address book import worked on", async () => {
    const task = {
      taskId: "t1", type: "domain-addressbook-import", status: "completed",
      additionalInformation: { domain: "open-paas.org", addressBookId: "507f1f77" },
    } as unknown as TaskDetailResponse;
    render(<MemoryRouter><TaskSummary task={task} /></MemoryRouter>);
    expect(await screen.findByText(/tasks.targetCalendar.team-addressbook Partners/)).not.toBeNull();
  });

  it("links the user of an archival in the details", () => {
    renderDetails({ targetUser: "alice@open-paas.org", archivedEventCount: 0 });
    expect(screen.getByRole("link", { name: "alice@open-paas.org" }).getAttribute("href")).toBe("/users/user/alice%40open-paas.org");
  });

  it("labels the counters of the resend of one unsent mail and links its mail", () => {
    const grid = renderTaskOfType("resend-unsent-mails", {
      type: "resend-unsent-mails", sentCount: 0, failedCount: 1, unsentMailId: "qa-mail-1", sender: null, recipient: null, limit: null,
    });
    expect(grid.textContent).toContain("tasks.info.sentMailCount0");
    expect(grid.textContent).toContain("tasks.info.failedMailCount1");
    expect(grid.textContent).toContain("tasks.info.unsentMail");
    expect(grid.textContent).not.toMatch(/sentCount|failedCount|unsentMailId|sender|recipient|limit/);
    expect(screen.getByRole("link", { name: "qa-mail-1" }).getAttribute("href")).toBe("/unsent-mails/mail/qa-mail-1");
  });

  it("labels the counters and filters of the deletion of the unsent mails", () => {
    const grid = renderTaskOfType("delete-unsent-mails", {
      type: "delete-unsent-mails", deletedCount: 4, failedCount: 0, sender: "alice@example.com", recipient: null, limit: 10,
    });
    expect(grid.textContent).toContain("tasks.info.deletedMailCount4");
    expect(grid.textContent).toContain("tasks.info.failedMailCount0");
    expect(grid.textContent).toContain("unsentMails.senderalice@example.com");
    expect(grid.textContent).toContain("tasks.info.limit10");
    expect(grid.textContent).not.toMatch(/deletedCount|failedCount|recipient/);
  });

  it("labels the counters and the cutoff date of the purge of the unsent mails", () => {
    const grid = renderTaskOfType("purge-unsent-mails", {
      type: "purge-unsent-mails",
      timestamp: "2026-09-26T10:05:00Z",
      createdBefore: "2026-08-27T10:05:00Z",
      deletedCount: 5,
      failedCount: 0,
    });
    expect(grid.textContent).toContain(`tasks.info.mailsCreatedBefore${formatDate("2026-08-27T10:05:00Z")}`);
    expect(grid.textContent).toContain("tasks.info.deletedMailCount5");
    expect(grid.textContent).toContain("tasks.info.failedMailCount0");
    expect(grid.textContent).not.toMatch(/createdBefore|deletedCount|failedCount|2026-08-27T/);
  });

  it("labels the counters and the date of the prune of the sync change logs", () => {
    const grid = renderTaskOfType("prune-sync-changes", {
      type: "prune-sync-changes",
      timestamp: "2026-08-27T10:05:00Z",
      calendarChangesDeleted: 5321,
      addressBookChangesDeleted: 87,
    });
    expect(grid.textContent).toContain(`tasks.info.timestamp${formatDate("2026-08-27T10:05:00Z")}`);
    expect(grid.textContent).toContain("tasks.info.calendarChangesDeleted5321");
    expect(grid.textContent).toContain("tasks.info.addressBookChangesDeleted87");
  });
});

describe("task summary: what a failure means", () => {
  const renderSummary = (type: string, status: string) => {
    const task = {
      taskId: "t1", type, status, failedDate: status === "failed" ? "2026-08-27T10:05:00Z" : undefined,
      completedDate: status === "completed" ? "2026-08-27T10:05:00Z" : undefined, additionalInformation: {},
    } as unknown as TaskDetailResponse;
    render(<MemoryRouter><TaskSummary task={task} /></MemoryRouter>);
  };

  it("tells that a failed prune of the sync change logs means Sabre failed", () => {
    renderSummary("prune-sync-changes", "failed");
    expect(screen.getByText("tasks.failedAt").nextElementSibling!.textContent).toContain("tasks.failureNote.pruneSyncChanges");
  });

  it("adds nothing to a completed prune", () => {
    renderSummary("prune-sync-changes", "completed");
    expect(screen.queryByText("tasks.failureNote.pruneSyncChanges")).toBeNull();
  });

  it("adds nothing to the failure of another task", () => {
    renderSummary("schedule-alarms", "failed");
    expect(screen.queryByText(/tasks\.failureNote/)).toBeNull();
  });
});

describe("task summary: the type of a Trash or Spam cleanup", () => {
  const typeRow = (runningOptions: Record<string, unknown>) => {
    const task = {
      taskId: "t1", type: "ExpireMailboxTask", status: "completed",
      additionalInformation: { type: "ExpireMailboxTask", runningOptions },
    } as unknown as TaskDetailResponse;
    render(<MemoryRouter><TaskSummary task={task} /></MemoryRouter>);
    return screen.getByText("tasks.type").nextElementSibling!.textContent;
  };

  it.each([
    [{ mailbox: "Trash", user: "bob@example.com", olderThan: "5d" }, "users.tasks.cleanupTrash"],
    [{ mailbox: "Spam", user: "bob@example.com", olderThan: "5d" }, "users.tasks.cleanupSpam"],
    [{ mailbox: "Trash", user: null, olderThan: "30d" }, "commonTasks.cleanupTrashAll"],
    [{ mailbox: "Spam", user: null, olderThan: "30d" }, "commonTasks.cleanupSpamAll"],
  ])("names the cleanup %j after its folder and scope, next to its WebAdmin type", (runningOptions, label) => {
    expect(typeRow(runningOptions)).toBe(`${label}ExpireMailboxTask`);
  });
});

describe("task details: event dead letter redeliveries", () => {
  it("labels the counters and the group of a group redelivery", () => {
    const grid = renderTaskOfType("event-dead-letters-redeliver-group", {
      type: "event-dead-letters-redeliver-group",
      successfulRedeliveriesCount: 3,
      failedRedeliveriesCount: 1,
      group: "org.apache.james.MyListener$GroupA",
    });
    expect(grid.textContent).toContain("tasks.info.successfulRedeliveriesCount3");
    expect(grid.textContent).toContain("tasks.info.failedRedeliveriesCount1");
    expect(grid.textContent).toContain("tasks.info.grouporg.apache.james.MyListener$GroupA");
  });

  it("labels the insertion id of a one event redelivery", () => {
    const grid = renderTaskOfType("event-dead-letters-redeliver-one", {
      type: "event-dead-letters-redeliver-one",
      successfulRedeliveriesCount: 1,
      failedRedeliveriesCount: 0,
      group: "not.a.Group",
      insertionId: "6e0dd59d-660e-4d9b-b22f-0354479f47b4",
    });
    expect(grid.textContent).toContain("tasks.info.insertionId6e0dd59d");
  });

  it("names the group as the target, linked to its dead letters", () => {
    const task = {
      taskId: "t1", type: "event-dead-letters-redeliver-group", status: "completed",
      additionalInformation: { group: "not.a.Group", successfulRedeliveriesCount: 0, failedRedeliveriesCount: 0 },
    } as unknown as TaskDetailResponse;
    render(<MemoryRouter><TaskTarget task={task} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "not.a.Group" }).getAttribute("href")).toBe("/event-dead-letter/group/not.a.Group?page=1");
    expect(taskTarget(((key: string) => key) as never, task)).toBe("not.a.Group");
  });
});

describe("task details: contact autocomplete reindexing", () => {
  const COUNTERS = {
    processedContactCount: 1200,
    failedContactCount: 3,
    failedAddressBookCount: 1,
    failedUserCount: 0,
    failedDomainCount: 0,
  };
  const reindexTask = (status: string, additionalInformation: Record<string, unknown>) => ({
    taskId: "t1", type: "reindex-contact-autocomplete", status,
    failedDate: status === "failed" ? "2026-12-28T10:05:00Z" : undefined,
    completedDate: status === "completed" ? "2026-12-28T10:05:00Z" : undefined,
    additionalInformation: { type: "reindex-contact-autocomplete", ...additionalInformation },
  } as unknown as TaskDetailResponse);
  const renderSummary = (status: string, additionalInformation: Record<string, unknown>) =>
    render(<MemoryRouter><TaskSummary task={reindexTask(status, additionalInformation)} /></MemoryRouter>);

  it("labels its five counters", () => {
    const grid = renderTaskOfType("reindex-contact-autocomplete", { type: "reindex-contact-autocomplete", ...COUNTERS });
    expect(grid.textContent).toContain("tasks.info.processedContactCount1200");
    expect(grid.textContent).toContain("tasks.info.failedContactCount3");
    expect(grid.textContent).toContain("tasks.info.failedAddressBookCount1");
    expect(grid.textContent).toContain("tasks.info.failedUsers0");
    expect(grid.textContent).toContain("tasks.info.failedDomainCount0");
  });

  it.each([
    [{ username: "bob@example.com" }, "bob@example.com"],
    [{ domain: "example.com" }, "example.com"],
    [{}, null],
  ])("names the user or the domain it reindexed, when scoped: %j", (scope, target) => {
    expect(taskTarget(((key: string) => key) as never, reindexTask("completed", { ...COUNTERS, ...scope }))).toBe(target);
  });

  it("tells a PARTIAL run, reported as failed, from its failure counters", () => {
    renderSummary("failed", COUNTERS);
    expect(screen.getByText("tasks.failedAt").nextElementSibling!.textContent)
      .toContain("tasks.failureNote.contactAutocompleteReindexPartial");
  });

  it.each(["failedContactCount", "failedAddressBookCount", "failedUserCount", "failedDomainCount"])(
    "tells a partial run when only %s is above 0",
    (counter) => {
      renderSummary("failed", { processedContactCount: 5, [counter]: 1 });
      expect(screen.queryByText("tasks.failureNote.contactAutocompleteReindexPartial")).not.toBeNull();
    },
  );

  it("adds nothing to a failure without a failed item", () => {
    renderSummary("failed", { ...COUNTERS, failedContactCount: 0, failedAddressBookCount: 0 });
    expect(screen.queryByText(/tasks\.failureNote/)).toBeNull();
  });

  it("adds nothing to a completed run", () => {
    renderSummary("completed", { ...COUNTERS, failedContactCount: 0, failedAddressBookCount: 0 });
    expect(screen.queryByText(/tasks\.failureNote/)).toBeNull();
  });
});
