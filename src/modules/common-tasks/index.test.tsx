// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ProxyResolver, type HttpVerb, type ProxyRule } from "@/lib/proxy-resolver";

const proxy = vi.hoisted(() => ({ resolver: null as { isAllowed: (verb: never, pattern: string) => boolean } | null }));

vi.mock("@/lib/proxy-resolver-context", () => ({
  useIsAllowed: (verb: HttpVerb, pattern: string) => proxy.resolver!.isAllowed(verb as never, pattern),
}));
vi.mock("@/lib/config", () => ({ appConfig: { application: "MAIL", mode: "GLOBAL", sso: null } }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => async () => false }));
vi.mock("./api-client", () => ({}));

import CommonTasks from "./index";
import { parseCleanupDays } from "./cleanup-days";

function renderWith(rules: ProxyRule[]) {
  proxy.resolver = new ProxyResolver(rules);
  render(
    <MemoryRouter>
      <CommonTasks />
    </MemoryRouter>
  );
}

afterEach(cleanup);

describe("common tasks: platform-wide cleanup gates", () => {
  it("shows both cleanup buttons with /messages", () => {
    renderWith([{ verb: ["DELETE"], endpoint: "/messages" }]);
    expect(screen.queryByText("commonTasks.cleanupTrashAll")).not.toBeNull();
    expect(screen.queryByText("commonTasks.cleanupSpamAll")).not.toBeNull();
  });

  it.each([
    ["commonTasks.cleanupTrashAll", `curl -XDELETE "/messages?olderThan=5d&mailbox=Trash&useSavedDate"`],
    ["commonTasks.cleanupSpamAll", `curl -XDELETE "/messages?olderThan=5d&mailbox=Spam&useSavedDate"`],
  ])("shows in the Run tooltip of %s the command its dialog previews", async (label, command) => {
    renderWith([{ verb: ["DELETE"], endpoint: "/messages" }]);
    const row = screen.getByText(label).closest("[data-task-row]") as HTMLElement;
    fireEvent.focus(within(row).getByRole("button", { name: /^common\.run / }));

    expect((await screen.findByRole("tooltip")).textContent).toBe(command);
  });

  it("hides them with the user-scoped rule, which does not cover a call without user", () => {
    renderWith([{ endpoint: "/messages?user=%@{domain}" }]);
    expect(screen.queryByText("commonTasks.cleanupTrashAll")).toBeNull();
    expect(screen.queryByText("commonTasks.cleanupSpamAll")).toBeNull();
  });
});

describe("common tasks: platform-wide tasks under the mail baseline", () => {
  // The /messages and /quota/users rules of functional-admin-mail-baseline.json, behind its
  // leading POST /messages deny: James ignores user/domain on POST and acts on every tenant.
  const mailBaselineRules: ProxyRule[] = [
    { denied: true, verb: ["POST"], endpoint: "/messages" },
    { verb: ["DELETE"], endpoint: "/messages?user=%@{domain}" },
    { verb: ["GET"], endpoint: "/quota/users?domain={domain}" },
  ];

  it.each(["commonTasks.fixMessageInconsistencies", "commonTasks.recomputeMailboxQuota"])(
    "hides %s from a tenant admin holding the baseline",
    (label) => {
      renderWith(mailBaselineRules);
      expect(screen.queryByText(label)).toBeNull();
    }
  );

  it("keeps hiding message inconsistencies when a later rule grants POST /messages", () => {
    renderWith([...mailBaselineRules, { verb: ["POST"], endpoint: "/messages" }]);
    expect(screen.queryByText("commonTasks.fixMessageInconsistencies")).toBeNull();
  });
});

describe("parseCleanupDays", () => {
  it.each([["1", 1], ["30", 30], [" 7 ", 7]])("accepts %j", (value, expected) => {
    expect(parseCleanupDays(value)).toBe(expected);
  });

  it.each(["0", "-3", "", "1.5", "3abc", "abc"])("rejects %j", (value) => {
    expect(parseCleanupDays(value)).toBeNull();
  });
});

describe("common tasks: cleaning up old tasks validation", () => {
  const cleanupRow = () => {
    renderWith([{ verb: ["DELETE"], endpoint: "/tasks" }]);
    const input = screen.getByLabelText("commonTasks.days") as HTMLInputElement;
    const row = input.closest("[data-task-row]") as HTMLElement;
    return { input, runButton: within(row).getByRole("button", { name: /^common\.run / }) };
  };

  it("enables Run without validation message for the default value", () => {
    const { runButton } = cleanupRow();
    expect((runButton as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText("commonTasks.invalidCleanupDays")).toBeNull();
  });

  it.each(["0", "-3", ""])("disables Run and shows a validation message for %j", (value) => {
    const { input, runButton } = cleanupRow();
    fireEvent.change(input, { target: { value } });
    expect((runButton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText("commonTasks.invalidCleanupDays")).not.toBeNull();
  });
});

describe("common tasks: send an email", () => {
  it("lists it under the server group with POST /mail-transfer-service, and opens its dialog", () => {
    renderWith([{ verb: ["POST"], endpoint: "/mail-transfer-service" }]);
    const serverGroup = screen.getByRole("region", { name: "commonTasks.group.server" });
    const row = within(serverGroup).getByText("commonTasks.sendEmail").closest("[data-task-row]") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: /^common\.run / }));

    expect(screen.getByRole("dialog", { name: "sendEmail.title" })).not.toBeNull();
  });

  it("hides it without POST /mail-transfer-service", () => {
    renderWith([{ verb: ["GET"], endpoint: "/mail-transfer-service" }, { verb: ["POST"], endpoint: "/servers" }]);
    expect(screen.queryByText("commonTasks.sendEmail")).toBeNull();
  });
});

describe("common tasks: groups and filter", () => {
  const groupHeadings = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent).filter((text) => text?.startsWith("commonTasks.group."));
  const ALL: ProxyRule[] = [{ verb: ["GET", "POST", "PUT", "PATCH", "DELETE"], endpoint: "/**" }];

  it("lists the tasks under the four headings, in order", () => {
    renderWith(ALL);
    expect(groupHeadings()).toEqual([
      "commonTasks.group.search",
      "commonTasks.group.consistency",
      "commonTasks.group.cleanup",
      "commonTasks.group.server",
    ]);
    const cleanupGroup = screen.getByRole("region", { name: "commonTasks.group.cleanup" });
    expect(within(cleanupGroup).queryByText("commonTasks.blobGarbageCollection")).not.toBeNull();
    expect(within(cleanupGroup).queryByText("commonTasks.cleaningUpOldTasks")).not.toBeNull();
  });

  it("lists the Twake Space reindex under consistency repair, and its purge under cleanup", () => {
    renderWith(ALL);
    const consistencyGroup = screen.getByRole("region", { name: "commonTasks.group.consistency" });
    const cleanupGroup = screen.getByRole("region", { name: "commonTasks.group.cleanup" });
    expect(within(consistencyGroup).queryByText("commonTasks.twakeSpaceReindex")).not.toBeNull();
    expect(within(cleanupGroup).queryByText("commonTasks.twakeSpacePurge")).not.toBeNull();
  });

  it("marks the Twake Space purge as modifying data, not as deleting it", () => {
    renderWith([{ verb: ["POST"], endpoint: "/spaces?action=purge" }]);
    expect(screen.queryByText("tasks.risk.caution")).not.toBeNull();
    expect(screen.queryByText("tasks.risk.destructive")).toBeNull();
  });

  it.each([
    ["purge", "commonTasks.twakeSpacePurge", "commonTasks.twakeSpaceReindex"],
    ["reindex", "commonTasks.twakeSpaceReindex", "commonTasks.twakeSpacePurge"],
  ])("grants the Twake Space %s on its own", (action, shown, hidden) => {
    renderWith([{ verb: ["POST"], endpoint: `/spaces?action=${action}` }]);
    expect(screen.queryByText(shown)).not.toBeNull();
    expect(screen.queryByText(hidden)).toBeNull();
  });

  it("lists the mail usage report under consistency repair, right after the quota recomputation, as safe", () => {
    renderWith(ALL);
    const consistencyGroup = screen.getByRole("region", { name: "commonTasks.group.consistency" });
    const names = within(consistencyGroup).queryAllByText(/^commonTasks\.(recomputeMailboxQuota|reportMailUsage)$/).map((node) => node.textContent);
    expect(names).toEqual(["commonTasks.recomputeMailboxQuota", "commonTasks.reportMailUsage"]);
  });

  it("grants the mail usage report on its own action, apart from the quota recomputation", () => {
    renderWith([{ verb: ["POST"], endpoint: "/quota/usage?action=report" }]);
    expect(screen.queryByText("commonTasks.reportMailUsage")).not.toBeNull();
    expect(screen.queryByText("commonTasks.recomputeMailboxQuota")).toBeNull();
    expect(screen.queryByText("tasks.risk.caution")).toBeNull();
    expect(screen.queryByText("tasks.risk.destructive")).toBeNull();
  });

  it("hides the mail usage report from a profile granting the quota recomputation only", () => {
    renderWith([{ verb: ["POST"], endpoint: "/quota/users" }]);
    expect(screen.queryByText("commonTasks.reportMailUsage")).toBeNull();
  });

  it("lists the Rspamd reports under Server, as caution", () => {
    renderWith(ALL);
    const serverGroup = screen.getByRole("region", { name: "commonTasks.group.server" });
    const names = within(serverGroup).queryAllByText(/^commonTasks\.rspamdReport(Spam|Ham)$/).map((node) => node.textContent);
    expect(names).toEqual(["commonTasks.rspamdReportSpam", "commonTasks.rspamdReportHam"]);
  });

  it.each([
    ["reportSpam", "commonTasks.rspamdReportSpam", "commonTasks.rspamdReportHam"],
    ["reportHam", "commonTasks.rspamdReportHam", "commonTasks.rspamdReportSpam"],
  ])("grants the Rspamd %s on its own", (action, shown, hidden) => {
    renderWith([{ verb: ["POST"], endpoint: `/rspamd?action=${action}` }]);
    expect(screen.queryByText(shown)).not.toBeNull();
    expect(screen.queryByText(hidden)).toBeNull();
    expect(screen.queryByText("tasks.risk.caution")).not.toBeNull();
  });

  it("describes every task", () => {
    renderWith(ALL);
    expect(screen.queryByText("commonTasks.desc.recomputeMailboxQuota")).not.toBeNull();
    expect(screen.queryByText("commonTasks.desc.reloadCertificates")).not.toBeNull();
  });

  it("keeps only the tasks matching the filter, and says when none does", () => {
    renderWith(ALL);
    const filter = screen.getByLabelText("commonTasks.filter");

    fireEvent.change(filter, { target: { value: "QUOTA" } });
    expect(screen.queryByText("commonTasks.recomputeMailboxQuota")).not.toBeNull();
    expect(screen.queryByText("commonTasks.blobGarbageCollection")).toBeNull();

    fireEvent.change(filter, { target: { value: "zzz" } });
    expect(screen.queryByText("commonTasks.noMatch")).not.toBeNull();
    expect(screen.getByText("commonTasks.noMatch").className).toContain("[overflow-wrap:anywhere]");
    expect(groupHeadings()).toEqual([]);
  });
});
