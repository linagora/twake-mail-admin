import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ post: vi.fn(), delete: vi.fn() }));

vi.mock("@/lib/apiClient", () => ({
  apiClient: { get: vi.fn(), post: http.post, put: vi.fn(), patch: vi.fn(), delete: http.delete },
  getRaw: vi.fn(),
}));
vi.mock("@/lib/config", () => ({ appConfig: { application: "MAIL", mode: "GLOBAL", sso: null } }));

import {
  runAllUsersReindexTask,
  runBlobGarbageCollectionTask,
  runCleanupJmapUploadsTask,
  runContactAutocompleteReindexTask,
  runFixMappingTask,
  runMailUsageReportTask,
  runPruneSyncChangesTask,
  runRspamdReportTask,
  summarizeAllUsersReindex,
} from "./api-client";

describe("prune of the sync change logs", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("asks the side service to prune the sync changes of every calendar and address book", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    await expect(runPruneSyncChangesTask()).resolves.toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/syncChanges?action=prune");
  });
});

describe("contact autocomplete reindexing of everyone", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("asks the side service to reindex every user, domain and team, without a body", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    await expect(runContactAutocompleteReindexTask()).resolves.toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/contacts/autocomplete?task=reindex");
  });
});

describe("Rspamd reports", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("reports the spam with the options set, leaving the empty ones to the server", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    await expect(runRspamdReportTask("reportSpam", { messagesPerSecond: "10", period: "1d", samplingProbability: "", classifiedAsSpam: "true" }))
      .resolves.toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/rspamd?action=reportSpam&messagesPerSecond=10&period=1d&classifiedAsSpam=true");
  });

  it("reports the ham", async () => {
    await runRspamdReportTask("reportHam");
    expect(http.post).toHaveBeenCalledWith("/rspamd?action=reportHam");
  });
});

describe("per user reindexing", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("schedules a rebuildAll reindexing of every user", async () => {
    http.post.mockResolvedValue({ taskIds: {}, erroredUsers: [] });
    await runAllUsersReindexTask({ messagesPerSecond: "50" });
    expect(http.post).toHaveBeenCalledWith("/users?action=reindex&mode=rebuildAll&messagesPerSecond=50");
  });

  it("counts one planned task per user in taskIds", () => {
    const taskIds = Object.fromEntries(
      ["alice", "bob", "charlotte", "david", "eve", "frank", "grace", "heidi"].map((name, index) => [
        `${name}@example.com`,
        `task-${index}`,
      ])
    );
    expect(summarizeAllUsersReindex({ taskIds, erroredUsers: [] })).toEqual({ planned: 8, errors: 0 });
  });

  it("counts the errored users", () => {
    expect(
      summarizeAllUsersReindex({ taskIds: { "alice@example.com": "task-1" }, erroredUsers: ["bob@example.com"] })
    ).toEqual({ planned: 1, errors: 1 });
  });

  it("tolerates an empty response", () => {
    expect(summarizeAllUsersReindex(undefined)).toEqual({ planned: 0, errors: 0 });
    expect(summarizeAllUsersReindex({})).toEqual({ planned: 0, errors: 0 });
  });
});

describe("common tasks URLs", () => {
  beforeEach(() => {
    http.post.mockReset();
    http.delete.mockReset();
  });

  it("fixes mapping denormalization without a trailing separator", async () => {
    await runFixMappingTask();
    expect(http.post).toHaveBeenCalledWith("/cassandra/mappings?action=SolveInconsistencies");
  });

  it("cleans up expired JMAP uploads without a trailing separator", async () => {
    await runCleanupJmapUploadsTask();
    expect(http.delete).toHaveBeenCalledWith("/jmap/uploads?scope=expired");
  });

  it("reports the usage of every mailbox to Twake Workplace", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    expect(await runMailUsageReportTask()).toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/quota/usage?action=report");
  });

  it("joins the blob garbage collection parameters with '&'", async () => {
    await runBlobGarbageCollectionTask({ associatedProbability: "0.01", expectedBlobCount: "1000000" });
    expect(http.delete).toHaveBeenCalledWith(
      "/blobs?scope=unreferenced&associatedProbability=0.01&expectedBlobCount=1000000"
    );
  });
});
