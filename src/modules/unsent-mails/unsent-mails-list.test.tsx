// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { UnsentMail, UnsentMailId } from "./types";

const MAIL: UnsentMail = {
  id: "mail-1",
  mailFrom: "alice@example.com",
  rcptTo: ["bob@example.com"],
  body: "",
  createdAt: "2026-10-16T10:00:00Z",
  sendingTrials: [],
};

const getUnsentMailIds = vi.fn(async (): Promise<UnsentMailId[]> => [{ id: MAIL.id }]);

const ui = vi.hoisted(() => ({
  confirmed: false,
  toast: vi.fn(),
  taskCreatedToast: vi.fn(),
  resendUnsentMail: vi.fn(),
  purgeUnsentMails: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => ui.confirm }));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: ui.toast }), toast: ui.toast }));
vi.mock("@/hooks/use-task-created-toast", () => ({ useTaskCreatedToast: () => ui.taskCreatedToast }));
vi.mock("./api-client", () => ({
  getUnsentMailIds: () => getUnsentMailIds(),
  getUnsentMail: vi.fn(async () => MAIL),
  deleteUnsentMail: vi.fn(),
  deleteAllUnsentMails: vi.fn(),
  resendAllUnsentMails: vi.fn(),
  resendUnsentMail: ui.resendUnsentMail,
  purgeUnsentMails: ui.purgeUnsentMails,
  downloadUnsentMail: vi.fn(),
  isUnsentMailGone: (error: { response?: { status?: number } }) => error?.response?.status === 404,
}));

import UnsentMailsList from "./unsent-mails-list";

function renderList() {
  render(
    <MemoryRouter>
      <UnsentMailsList />
    </MemoryRouter>
  );
}

function filterByRecipient(query: string) {
  fireEvent.change(screen.getByPlaceholderText("unsentMails.searchRecipient"), {
    target: { value: query },
  });
}

afterEach(() => {
  cleanup();
  getUnsentMailIds.mockReset();
  getUnsentMailIds.mockImplementation(async () => [{ id: MAIL.id }]);
  ui.confirmed = false;
  ui.toast.mockReset();
  ui.taskCreatedToast.mockReset();
  ui.resendUnsentMail.mockReset();
  ui.purgeUnsentMails.mockReset();
  ui.confirm.mockReset().mockImplementation(async () => ui.confirmed);
});

ui.confirm.mockImplementation(async () => ui.confirmed);

describe("unsent mails: resend of a mail that is gone", () => {
  it("tells the mail no longer exists, starts no task and refreshes the list", async () => {
    ui.confirmed = true;
    ui.resendUnsentMail.mockRejectedValue({ response: { status: 404 } });
    renderList();
    await screen.findByText("alice@example.com");
    getUnsentMailIds.mockImplementation(async () => []);

    fireEvent.click(screen.getByTitle("unsentMails.resendTooltip"));

    await waitFor(() => expect(ui.toast).toHaveBeenCalledWith({ title: "unsentMails.mailGone" }));
    expect(ui.taskCreatedToast).not.toHaveBeenCalled();
    expect(await screen.findByText("unsentMails.empty")).not.toBeNull();
  });

  it("still reports any other failure as a resend error", async () => {
    ui.confirmed = true;
    ui.resendUnsentMail.mockRejectedValue({ response: { status: 500 } });
    renderList();
    await screen.findByText("alice@example.com");

    fireEvent.click(screen.getByTitle("unsentMails.resendTooltip"));

    await waitFor(() =>
      expect(ui.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "unsentMails.errorResending" }))
    );
    expect(ui.taskCreatedToast).not.toHaveBeenCalled();
  });
});

describe("unsent mails list: empty state", () => {
  it("tells when there is no unsent mail", async () => {
    getUnsentMailIds.mockImplementation(async () => []);
    renderList();
    expect(await screen.findByText("unsentMails.empty")).not.toBeNull();
    expect(screen.queryByText("unsentMails.noMatch")).toBeNull();
  });

  it("tells when no unsent mail matches the filters", async () => {
    getUnsentMailIds.mockImplementation(async () => []);
    renderList();
    await screen.findByText("unsentMails.empty");
    filterByRecipient("bob@open-paas.org");
    expect(screen.getByText("unsentMails.noMatch")).not.toBeNull();
    expect(screen.queryByText("unsentMails.empty")).toBeNull();
  });

  it("tells when the filters exclude every listed mail", async () => {
    renderList();
    await screen.findByText("alice@example.com");
    filterByRecipient("carol@example.com");
    expect(screen.getByText("unsentMails.noMatch")).not.toBeNull();
    expect(screen.queryByText(MAIL.id)).toBeNull();
  });

  it("shows no empty-state message when mails are listed", async () => {
    renderList();
    await screen.findByText("alice@example.com");
    expect(screen.queryByText("unsentMails.empty")).toBeNull();
    expect(screen.queryByText("unsentMails.noMatch")).toBeNull();
  });
});

describe("unsent mails: bulk actions without unsent mail", () => {
  it("disables Resend all and Delete all when there is no unsent mail", async () => {
    getUnsentMailIds.mockImplementation(async () => []);
    renderList();

    await screen.findByText("unsentMails.empty");
    for (const label of ["unsentMails.resendAll", "unsentMails.deleteAll"]) {
      expect((screen.getByText(label).closest("button") as HTMLButtonElement).disabled).toBe(true);
    }
  });
});

describe("unsent mails: purge of the old unsent mails", () => {
  const purgeButton = () => screen.getByText("commonTasks.purgeUnsentMails").closest("button") as HTMLButtonElement;

  it("previews the purge with its default retention, without any selection filter", async () => {
    renderList();
    await screen.findByText("alice@example.com");
    filterByRecipient("bob@example.com");

    expect(purgeButton().title).toBe("curl -XPOST /unsentMails?action=purge&olderThan=30d");
  });

  it("asks for an irreversible confirmation, then runs the purge and refreshes the list once it ended", async () => {
    ui.purgeUnsentMails.mockResolvedValue({ taskId: "task-1" });
    ui.confirm.mockImplementation(async ({ action }: { action: () => Promise<void> }) => {
      await action();
      return true;
    });
    renderList();
    await screen.findByText("alice@example.com");

    fireEvent.click(purgeButton());

    await waitFor(() => expect(ui.taskCreatedToast).toHaveBeenCalled());
    expect(ui.confirm).toHaveBeenCalledWith(expect.objectContaining({
      header: "commonTasks.purgeUnsentMails",
      destructive: true,
      consequence: "confirm.consequence.purgeUnsentMails",
      typeToConfirm: "confirm.deleteWord",
    }));
    // No field touched: the server applies its 30 days
    expect(ui.purgeUnsentMails).toHaveBeenCalledWith(undefined);
    const [taskId, , name, onEnded] = ui.taskCreatedToast.mock.calls[0];
    expect([taskId, name]).toEqual(["task-1", "commonTasks.purgeUnsentMails"]);

    getUnsentMailIds.mockImplementation(async () => []);
    onEnded({ taskId: "task-1" });
    expect(await screen.findByText("unsentMails.empty")).not.toBeNull();
  });

  it("is disabled when there is no unsent mail", async () => {
    getUnsentMailIds.mockImplementation(async () => []);
    renderList();
    await screen.findByText("unsentMails.empty");
    expect(purgeButton().disabled).toBe(true);
  });
});
