// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { UnsentMail } from "../types";

const LONG_SENDER = "averyveryverylongsenderaddress.with.many.parts@open-paas.org";
const LONG_RECIPIENT = "anotherveryverylongrecipientaddress.with.many.parts@open-paas.org";

const MAIL: UnsentMail = {
  id: "qa-1",
  mailFrom: LONG_SENDER,
  rcptTo: [LONG_RECIPIENT],
  body: "Subject: QA\r\n\r\nhello",
  createdAt: "2026-12-01T10:00:00Z",
  sendingTrials: [],
};

const ui = vi.hoisted(() => ({
  confirmed: false,
  toast: vi.fn(),
  toastTaskCreated: vi.fn(),
  resendUnsentMail: vi.fn(),
}));

vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => vi.fn(async () => ui.confirmed) }));
// Everything is allowed, unless the raw mail is refused: the profile grants it as JSON only
const rawRefused = vi.hoisted(() => ({ value: false }));
vi.mock("@/lib/proxy-resolver-context", () => ({
  useIsAllowed: (_verb: string, _pattern: string, accept?: string) => !(rawRefused.value && accept === "message/rfc822"),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: ui.toast }), toast: ui.toast }));
vi.mock("@/hooks/use-task-created-toast", () => ({ useTaskCreatedToast: () => ui.toastTaskCreated }));
vi.mock("../api-client", () => ({
  getUnsentMail: vi.fn(async () => MAIL),
  deleteUnsentMail: vi.fn(),
  resendUnsentMail: ui.resendUnsentMail,
  downloadUnsentMail: vi.fn(),
  isUnsentMailGone: (error: { response?: { status?: number } }) => error?.response?.status === 404,
}));

import UnsentMailDetail from "./unsent-mail-detail";

function renderDetail() {
  render(
    <MemoryRouter initialEntries={[`/unsent-mails/mail/${MAIL.id}`]}>
      <Routes>
        <Route path="/unsent-mails/mail/:id" element={<UnsentMailDetail />} />
        <Route path="/unsent-mails" element={<p>unsent mails list</p>} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  rawRefused.value = false;
  ui.confirmed = false;
  ui.toast.mockReset();
  ui.toastTaskCreated.mockReset();
  ui.resendUnsentMail.mockReset();
});

describe("unsent mail detail: resend", () => {
  it("announces the task with the shared task toast, linked and followed to its end", async () => {
    ui.confirmed = true;
    ui.resendUnsentMail.mockResolvedValue({ taskId: "1726e6aa-7a8c-4722-bea6-9e49f8512970" });
    renderDetail();
    await screen.findByText(LONG_SENDER);

    fireEvent.click(screen.getByTitle("unsentMails.resendTooltip"));

    await waitFor(() =>
      expect(ui.toastTaskCreated).toHaveBeenCalledWith(
        "1726e6aa-7a8c-4722-bea6-9e49f8512970",
        "unsentMails.taskSubmitted",
        "taskTypes.resendUnsentMail"
      )
    );
    expect(ui.toast).not.toHaveBeenCalled();
  });
});

describe("unsent mail detail: resend of a mail that is gone", () => {
  it("tells the mail no longer exists, claims no task and goes back to the list", async () => {
    ui.confirmed = true;
    ui.resendUnsentMail.mockRejectedValue({ response: { status: 404 } });
    renderDetail();
    await screen.findByText(LONG_SENDER);

    fireEvent.click(screen.getByTitle("unsentMails.resendTooltip"));

    expect(await screen.findByText("unsent mails list")).not.toBeNull();
    expect(ui.toast).toHaveBeenCalledTimes(1);
    expect(ui.toast).toHaveBeenCalledWith({ title: "unsentMails.mailGone" });
  });
});

describe("unsent mail detail: long addresses", () => {
  it("lets a long sender break inside the address", async () => {
    renderDetail();
    const sender = await screen.findByText(LONG_SENDER);
    const list = sender.closest("dl")!;
    expect(list.className).toContain("[overflow-wrap:anywhere]");
    expect(sender.parentElement!.className).toContain("min-w-0");
  });

  it("lets a long recipient break inside the address", async () => {
    renderDetail();
    const recipient = await screen.findByText(LONG_RECIPIENT);
    expect(recipient.closest("dl")!.className).toContain("[overflow-wrap:anywhere]");
    expect(recipient.parentElement!.className).toContain("min-w-0");
  });
});

describe("unsent mail detail: download", () => {
  it("offers the download when the raw mail is granted", async () => {
    renderDetail();
    await screen.findByText(LONG_SENDER);
    expect(screen.getByTitle("unsentMails.downloadTooltip")).not.toBeNull();
  });

  it("hides the download when the mail is granted as JSON only", async () => {
    rawRefused.value = true;
    renderDetail();
    await screen.findByText(LONG_SENDER);
    expect(screen.queryByTitle("unsentMails.downloadTooltip")).toBeNull();
  });
});
