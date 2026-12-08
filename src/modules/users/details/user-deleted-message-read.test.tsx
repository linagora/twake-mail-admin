// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ toast: vi.fn() }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { item?: string }) => (options?.item ? `${key}:${options.item}` : key),
  }),
}));
vi.mock("react-router", () => ({ Link: () => null }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

import UserDeletedMessageVault from "./user-deleted-message-vault";
import { DeletedMessage } from "../types";

const deletedMessage: DeletedMessage = {
  messageId: "3294a976-ce63-491e-bd52-1b6f465ed7a2",
  originMailboxes: ["INBOX"],
  owner: "alice@example.com",
  deliveryDate: "2026-01-01T10:00:00Z",
  deletionDate: "2026-01-02T10:00:00Z",
  sender: "bob@example.com",
  recipients: ["alice@example.com"],
  subject: "Hello",
  hasAttachment: false,
  size: 1024,
};

const MIME = [
  "From: bob@example.com",
  "To: alice@example.com",
  "Subject: Hello",
  "Date: Thu, 1 Jan 2026 10:00:00 +0000",
  "Content-Type: text/html",
  "",
  "<b>bold</b><script>alert(1)</script>",
].join("\r\n");

const VIEW = "users.deletedVault.view:Hello";
const DOWNLOAD = "users.deletedVault.download:Hello";

let downloadedNames: string[];

beforeEach(() => {
  sessionStorage.clear();
  mocks.toast.mockReset();
  window.URL.createObjectURL = vi.fn(() => "blob:deleted");
  window.URL.revokeObjectURL = vi.fn();
  downloadedNames = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloadedNames.push(this.getAttribute("download") ?? "");
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const browse = async (
  onReadMessage: (messageId: string) => Promise<Blob>,
  onSearch = vi.fn().mockResolvedValue([deletedMessage]),
  canRead = true,
) => {
  render(
    <UserDeletedMessageVault
      label="alice@example.com"
      onSearch={onSearch}
      onRestore={vi.fn()}
      onReadMessage={onReadMessage}
      canRead={canRead}
    />
  );
  fireEvent.click(screen.getByText("users.deletedVault.title"));
  fireEvent.click(screen.getByRole("button", { name: "users.deletedVault.search" }));
  await screen.findByText(deletedMessage.messageId);
  return onSearch;
};

describe("deleted message vault: reading a message", () => {
  it("shows the MIME source as text in a dialog named after the message, with its parsed headers", async () => {
    const read = vi.fn().mockResolvedValue(new Blob([MIME]));
    await browse(read);

    fireEvent.click(screen.getByRole("button", { name: VIEW }));

    const dialog = await screen.findByRole("dialog");
    expect(read).toHaveBeenCalledWith(deletedMessage.messageId);
    expect(within(dialog).getByRole("heading").textContent).toBe("users.deletedVault.viewer.title:Hello");
    expect(within(dialog).getByText("Thu, 1 Jan 2026 10:00:00 +0000")).toBeTruthy();
    const source = within(dialog).getByLabelText("users.deletedVault.viewer.source");
    expect(source.textContent).toBe(MIME);
    expect(source.querySelector("b, script")).toBeNull();
  });

  it("downloads the message as <messageId>.eml and revokes its object URL", async () => {
    await browse(vi.fn().mockResolvedValue(new Blob([MIME])));

    fireEvent.click(screen.getByRole("button", { name: DOWNLOAD }));

    await waitFor(() => expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:deleted"));
    expect(downloadedNames).toEqual([`${deletedMessage.messageId}.eml`]);
  });

  it("says the message is no longer in the vault on a 404, and reads the list again", async () => {
    const gone = { response: { status: 404, data: { message: "message not found" } } };
    const onSearch = await browse(vi.fn().mockRejectedValue(gone));

    fireEvent.click(screen.getByRole("button", { name: VIEW }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "users.deletedVault.messageGone" }));
    expect(onSearch).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the server message on a 400", async () => {
    const badRequest = { response: { status: 400, data: { message: "Invalid messageId" } } };
    await browse(vi.fn().mockRejectedValue(badRequest));

    fireEvent.click(screen.getByRole("button", { name: VIEW }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "users.deletedVault.errorReading" })
    ));
  });

  it("hides View and Download with an explanation on a server without the route", async () => {
    const missingRoute = {
      response: { status: 404, data: { message: "GET /deletedMessages/users/alice%40example.com/messages/x can not be found" } },
    };
    await browse(vi.fn().mockRejectedValue(missingRoute));

    fireEvent.click(screen.getByRole("button", { name: DOWNLOAD }));

    await screen.findByText("users.deletedVault.readUnavailable");
    expect(screen.queryByRole("button", { name: VIEW })).toBeNull();
    expect(screen.queryByRole("button", { name: DOWNLOAD })).toBeNull();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("offers neither View nor Download when the route is not allowed", async () => {
    await browse(vi.fn(), undefined, false);

    expect(screen.queryByRole("button", { name: VIEW })).toBeNull();
    expect(screen.queryByRole("button", { name: DOWNLOAD })).toBeNull();
    expect(screen.queryByText("users.deletedVault.readUnavailable")).toBeNull();
  });
});
