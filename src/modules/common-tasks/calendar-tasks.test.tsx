// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ProxyResolver, type HttpVerb, type ProxyRule } from "@/lib/proxy-resolver";

const mocks = vi.hoisted(() => ({
  resolver: null as { isAllowed: (verb: never, pattern: string) => boolean } | null,
  confirm: vi.fn(),
  toast: vi.fn(),
  runTask: vi.fn(),
  actionError: undefined as unknown,
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/lib/proxy-resolver-context", () => ({
  useIsAllowed: (verb: HttpVerb, pattern: string) => mocks.resolver!.isAllowed(verb as never, pattern),
}));
vi.mock("@/lib/config", () => ({ appConfig: { application: "CALENDAR", mode: "GLOBAL", sso: null } }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/hooks/task-outcome", () => ({ followTask: vi.fn(async () => undefined) }));
vi.mock("@/hooks/use-run-task", () => ({ useRunTask: () => mocks.runTask }));
vi.mock("./api-client", () => ({}));

import CommonTasks from "./index";
import { TaskKey } from "./types";

const PRUNE = "commonTasks.pruneSyncChanges";
const PRUNE_RULE: ProxyRule = { verb: ["POST"], endpoint: "/syncChanges?action=prune" };

function renderWith(rules: ProxyRule[]) {
  mocks.resolver = new ProxyResolver(rules);
  render(
    <MemoryRouter>
      <CommonTasks />
    </MemoryRouter>
  );
}

const pruneRow = () => screen.getByText(PRUNE).closest("[data-task-row]") as HTMLElement;

const runPrune = () => {
  renderWith([PRUNE_RULE]);
  fireEvent.click(within(pruneRow()).getByRole("button", { name: /^common\.run / }));
};

const confirmOptions = async () => {
  await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(1));
  return mocks.confirm.mock.calls[0][0];
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actionError = undefined;
  mocks.confirm.mockImplementation(async ({ action }: { action: () => Promise<unknown> }) => {
    try {
      await action();
      return true;
    } catch (err) {
      mocks.actionError = err;
      return false;
    }
  });
});

afterEach(cleanup);

describe("calendar common tasks: prune the sync change logs", () => {
  it("lists it under cleanup, described, as modifying data rather than deleting user data", () => {
    renderWith([PRUNE_RULE]);
    const cleanupGroup = screen.getByRole("region", { name: "commonTasks.group.cleanup" });
    expect(within(cleanupGroup).queryByText(PRUNE)).not.toBeNull();
    expect(within(cleanupGroup).queryByText("commonTasks.desc.pruneSyncChanges")).not.toBeNull();
    expect(within(pruneRow()).queryByText("tasks.risk.caution")).not.toBeNull();
  });

  it("hides it without POST /syncChanges?action=prune", () => {
    renderWith([{ verb: ["POST"], endpoint: "/contacts?action=republish" }]);
    expect(screen.queryByText(PRUNE)).toBeNull();
  });

  it("shows the command in the Run tooltip", async () => {
    renderWith([PRUNE_RULE]);
    fireEvent.focus(within(pruneRow()).getByRole("button", { name: /^common\.run / }));

    expect((await screen.findByRole("tooltip")).textContent).toBe("curl -XPOST /syncChanges?action=prune");
  });

  it("says what it deletes before starting it, without a word to type", async () => {
    runPrune();

    const options = await confirmOptions();
    expect(options.consequence).toBe("confirm.consequence.pruneSyncChanges");
    expect(options.destructive).toBeUndefined();
    expect(options.typeToConfirm).toBeUndefined();
  });

  it("starts the prune task and announces it", async () => {
    mocks.runTask.mockResolvedValue("task-id");

    runPrune();

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledTimes(1));
    expect(mocks.runTask).toHaveBeenCalledWith(TaskKey.PRUNE_SYNC_CHANGES, undefined, {});
    expect(mocks.toast.mock.calls[0][0].title).toBe("common.taskCreated");
  });

  it("leaves a refusal to the dialog, which reports the server message", async () => {
    const refusal = { response: { status: 400, data: { message: "Invalid action" } } };
    mocks.runTask.mockRejectedValue(refusal);

    runPrune();

    await waitFor(() => expect(mocks.actionError).toBe(refusal));
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

describe("calendar common tasks: reindex the contact autocomplete of everyone", () => {
  const REINDEX = "commonTasks.contactAutocompleteReindex";
  const REINDEX_RULE: ProxyRule = { verb: ["POST"], endpoint: "/contacts/autocomplete?task=reindex" };
  const reindexRow = () => screen.getByText(REINDEX).closest("[data-task-row]") as HTMLElement;

  it("lists it under search, described, as a safe task", () => {
    renderWith([REINDEX_RULE]);
    const searchGroup = screen.getByRole("region", { name: "commonTasks.group.search" });
    expect(within(searchGroup).queryByText(REINDEX)).not.toBeNull();
    expect(within(searchGroup).queryByText("commonTasks.desc.contactAutocompleteReindex")).not.toBeNull();
    expect(within(reindexRow()).queryByText(/^tasks\.risk\./)).toBeNull();
  });

  it("hides it without POST /contacts/autocomplete?task=reindex", () => {
    renderWith([{ verb: ["POST"], endpoint: "/contacts?action=republish" }]);
    expect(screen.queryByText(REINDEX)).toBeNull();
  });

  it("shows the command in the Run tooltip", async () => {
    renderWith([REINDEX_RULE]);
    fireEvent.focus(within(reindexRow()).getByRole("button", { name: /^common\.run / }));

    expect((await screen.findByRole("tooltip")).textContent).toBe("curl -XPOST /contacts/autocomplete?task=reindex");
  });

  it("starts the reindexing and announces it", async () => {
    mocks.runTask.mockResolvedValue("task-id");
    renderWith([REINDEX_RULE]);

    fireEvent.click(within(reindexRow()).getByRole("button", { name: /^common\.run / }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledTimes(1));
    expect(mocks.runTask).toHaveBeenCalledWith(TaskKey.CONTACT_AUTOCOMPLETE_REINDEX, undefined, {});
    expect(mocks.toast.mock.calls[0][0].title).toBe("common.taskCreated");
  });
});
