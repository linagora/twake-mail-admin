// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ProxyResolver, type HttpVerb, type ProxyRule } from "@/lib/proxy-resolver";

const mocks = vi.hoisted(() => ({
  resolver: null as { isAllowed: (verb: never, pattern: string) => boolean } | null,
  confirm: vi.fn(),
  toastTaskCreated: vi.fn(),
  runPruneSyncChangesTask: vi.fn(),
  actionError: undefined as unknown,
}));

vi.mock("@/lib/proxy-resolver-context", () => ({
  useIsAllowed: (verb: HttpVerb, pattern: string) => mocks.resolver!.isAllowed(verb as never, pattern),
}));
vi.mock("@/lib/config", () => ({ appConfig: { application: "CALENDAR", mode: "GLOBAL", sso: null } }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/hooks/use-task-created-toast", () => ({ useTaskCreatedToast: () => mocks.toastTaskCreated }));
vi.mock("./api-client", () => ({ runPruneSyncChangesTask: mocks.runPruneSyncChangesTask }));

import CommonTasks from "./index";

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
const runPrune = () => fireEvent.click(within(pruneRow()).getByRole("button", { name: /^common\.run / }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actionError = undefined;
  // Like the confirm dialog: a failed action is reported in the dialog, which stays open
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
  it("lists it under cleanup, as modifying data, with its description", () => {
    renderWith([PRUNE_RULE]);
    const cleanupGroup = screen.getByRole("region", { name: "commonTasks.group.cleanup" });
    expect(within(cleanupGroup).queryByText(PRUNE)).not.toBeNull();
    expect(within(pruneRow()).queryByText("commonTasks.desc.pruneSyncChanges")).not.toBeNull();
    expect(within(pruneRow()).queryByText("tasks.risk.caution")).not.toBeNull();
    expect(within(pruneRow()).queryByText("tasks.risk.destructive")).toBeNull();
  });

  it("shows its command in the Run tooltip", async () => {
    renderWith([PRUNE_RULE]);
    fireEvent.focus(within(pruneRow()).getByRole("button", { name: /^common\.run / }));

    expect((await screen.findByRole("tooltip")).textContent).toBe("curl -XPOST /syncChanges?action=prune");
  });

  it("hides it without POST /syncChanges?action=prune", () => {
    renderWith([{ verb: ["POST"], endpoint: "/contacts?action=republish" }]);
    expect(screen.queryByText(PRUNE)).toBeNull();
  });

  it("asks for confirmation with its consequence, then starts the task and toasts it", async () => {
    mocks.runPruneSyncChangesTask.mockResolvedValue({ taskId: "464269f0" });
    renderWith([PRUNE_RULE]);

    runPrune();

    await waitFor(() => expect(mocks.toastTaskCreated).toHaveBeenCalledWith("464269f0", undefined, PRUNE));
    expect(mocks.runPruneSyncChangesTask).toHaveBeenCalledTimes(1);
    expect(mocks.confirm.mock.calls[0][0]).toMatchObject({
      header: PRUNE,
      consequence: "confirm.consequence.pruneSyncChanges",
    });
  });

  it("lets the dialog report a refused task with the server message", async () => {
    const refusal = Object.assign(new Error("Invalid action"), { response: { status: 400, data: { message: "Invalid action" } } });
    mocks.runPruneSyncChangesTask.mockRejectedValue(refusal);
    renderWith([PRUNE_RULE]);

    runPrune();

    await waitFor(() => expect(mocks.actionError).toBe(refusal));
    expect(mocks.toastTaskCreated).not.toHaveBeenCalled();
  });
});
