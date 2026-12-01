// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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

vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => vi.fn(async () => false) }));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("../api-client", () => ({
  getUnsentMail: vi.fn(async () => MAIL),
  deleteUnsentMail: vi.fn(),
  resendUnsentMail: vi.fn(),
  downloadUnsentMail: vi.fn(),
}));

import UnsentMailDetail from "./unsent-mail-detail";

function renderDetail() {
  render(
    <MemoryRouter initialEntries={[`/unsent-mails/mail/${MAIL.id}`]}>
      <Routes>
        <Route path="/unsent-mails/mail/:id" element={<UnsentMailDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(cleanup);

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
