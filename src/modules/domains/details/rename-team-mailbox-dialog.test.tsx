// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
// The alias checkbox measures itself
import "@/test/resize-observer";

const mocks = vi.hoisted(() => ({
  renameTeamMailbox: vi.fn(),
  addUserAlias: vi.fn(),
  toast: vi.fn(),
  isAllowed: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: mocks.isAllowed }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("../api-client", () => ({ renameTeamMailbox: mocks.renameTeamMailbox }));
vi.mock("@/modules/users/api-client", () => ({ addUserAlias: mocks.addUserAlias }));

import RenameTeamMailboxDialog from "./rename-team-mailbox-dialog";
import { renameFailure, renameProblem } from "./team-mailbox-rename";

const httpError = (status: number, message = "server says no") =>
  new AxiosError(message, String(status), undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { statusCode: status, message },
  });

const handlers = () => ({ onClose: vi.fn(), onRenamed: vi.fn(), onStale: vi.fn() });

const renderDialog = (props: Partial<Parameters<typeof RenameTeamMailboxDialog>[0]> = {}) => {
  const callbacks = handlers();
  render(<RenameTeamMailboxDialog open domain="example.com" name="sales" {...callbacks} {...props} />);
  return { ...callbacks, dialog: screen.getByRole("dialog") };
};

const typeNewName = (dialog: HTMLElement, value: string) =>
  fireEvent.change(within(dialog).getByLabelText("domains.teamMailboxRename.newName"), { target: { value } });

const submit = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole("button", { name: "domains.teamMailboxRename.submit" }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isAllowed.mockReturnValue(true);
  mocks.renameTeamMailbox.mockResolvedValue(undefined);
  mocks.addUserAlias.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe("renameProblem", () => {
  it("refuses the current name", () => {
    expect(renameProblem("sales", "sales")).toBe("unchanged");
  });

  it("refuses what team mailbox creation refuses", () => {
    expect(renameProblem("sales", "#sales")).toBe("leadingHash");
    expect(renameProblem("sales", "a".repeat(191))).toBe("tooLong");
  });

  it("accepts another valid name", () => {
    expect(renameProblem("sales", "marketing")).toBeNull();
  });
});

describe("renameFailure", () => {
  it.each([
    [400, "invalid"],
    [404, "missing"],
    [409, "conflict"],
    [500, "partial"],
  ])("reads a %i as %s", (status, failure) => {
    expect(renameFailure(httpError(status))).toBe(failure);
  });

  it("reads a missing route as a backend without the rename", () => {
    expect(renameFailure(httpError(404, "POST /domains/example.com/team-mailboxes/sales/rename/marketing can not be found")))
      .toBe("unsupported");
  });

  it("knows nothing of other errors", () => {
    expect(renameFailure(httpError(503))).toBeNull();
    expect(renameFailure(new Error("network"))).toBeNull();
  });
});

describe("rename team mailbox dialog", () => {
  it("focuses the new name and previews the new address", () => {
    const { dialog } = renderDialog();
    const field = within(dialog).getByLabelText("domains.teamMailboxRename.newName");
    expect(document.activeElement).toBe(field);
    expect(within(dialog).getByText("@example.com")).not.toBeNull();

    typeNewName(dialog, "marketing");

    expect(within(dialog).getByText("marketing@example.com")).not.toBeNull();
  });

  it("refuses the current name without sending it", () => {
    const { dialog } = renderDialog();
    typeNewName(dialog, "sales");

    expect(within(dialog).getByText("domains.teamMailboxRename.unchanged")).not.toBeNull();
    submit(dialog);
    expect(mocks.renameTeamMailbox).not.toHaveBeenCalled();
  });

  it("refuses a name another listed team mailbox holds", () => {
    const { dialog } = renderDialog({ existingNames: ["marketing"] });
    typeNewName(dialog, "marketing");
    submit(dialog);

    expect(within(dialog).getByRole("alert").textContent).toContain("domains.teamMailboxRename.alreadyExists");
    expect(mocks.renameTeamMailbox).not.toHaveBeenCalled();
  });

  it("renames on Enter, then keeps the old address as an alias of the new one", async () => {
    const { dialog, onRenamed } = renderDialog();
    typeNewName(dialog, "marketing");
    fireEvent.submit(within(dialog).getByLabelText("domains.teamMailboxRename.newName").closest("form")!);

    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith("marketing"));
    expect(mocks.renameTeamMailbox).toHaveBeenCalledWith("example.com", "sales", "marketing");
    expect(mocks.addUserAlias).toHaveBeenCalledWith("marketing@example.com", "sales@example.com");
  });

  it("adds no alias once the operator unticks it", async () => {
    const { dialog, onRenamed } = renderDialog();
    typeNewName(dialog, "marketing");
    fireEvent.click(within(dialog).getByRole("checkbox"));
    submit(dialog);

    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith("marketing"));
    expect(mocks.addUserAlias).not.toHaveBeenCalled();
  });

  it("warns that the old address stops receiving mail only when no alias keeps it", () => {
    const { dialog } = renderDialog();
    expect(within(dialog).queryByText(/domains.teamMailboxRename.oldAddressStops/)).toBeNull();

    fireEvent.click(within(dialog).getByRole("checkbox"));
    expect(within(dialog).getByText(/domains.teamMailboxRename.oldAddressStops/)).not.toBeNull();

    fireEvent.click(within(dialog).getByRole("checkbox"));
    expect(within(dialog).queryByText(/domains.teamMailboxRename.oldAddressStops/)).toBeNull();
  });

  it("offers no alias when the profile refuses it", async () => {
    mocks.isAllowed.mockImplementation((_verb: string, pattern: string) => !pattern.startsWith("/address/aliases"));
    const { dialog, onRenamed } = renderDialog();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    expect(within(dialog).getByText(/domains.teamMailboxRename.oldAddressStops/)).not.toBeNull();

    typeNewName(dialog, "marketing");
    submit(dialog);

    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith("marketing"));
    expect(mocks.addUserAlias).not.toHaveBeenCalled();
  });

  it("reports a failed alias apart from the successful rename", async () => {
    mocks.addUserAlias.mockRejectedValue(httpError(400));
    const { dialog, onRenamed } = renderDialog();
    typeNewName(dialog, "marketing");
    submit(dialog);

    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith("marketing"));
    const titles = mocks.toast.mock.calls.map(([toast]) => toast.title);
    expect(titles.some((title) => title.startsWith("domains.teamMailboxRename.renamed"))).toBe(true);
    expect(titles.some((title) => title.startsWith("domains.teamMailboxRename.aliasFailed"))).toBe(true);
  });

  it("keeps the dialog open on a conflict, with its meaning and the server message", async () => {
    mocks.renameTeamMailbox.mockRejectedValue(httpError(409, "marketing@example.com is a user"));
    const { dialog, onRenamed, onClose, onStale } = renderDialog();
    typeNewName(dialog, "marketing");
    submit(dialog);

    expect(await within(dialog).findByText(/domains.teamMailboxRename.failure.conflict/)).not.toBeNull();
    expect(within(dialog).getByText("marketing@example.com is a user")).not.toBeNull();
    expect(onRenamed).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(onStale).not.toHaveBeenCalled();
    expect(mocks.addUserAlias).not.toHaveBeenCalled();
  });

  it.each([
    [404, "missing"],
    [500, "partial"],
  ])("tells the list it is stale on a %i", async (status, failure) => {
    mocks.renameTeamMailbox.mockRejectedValue(httpError(status));
    const { dialog, onRenamed, onStale } = renderDialog();
    typeNewName(dialog, "marketing");
    submit(dialog);

    expect(await within(dialog).findByText(new RegExp(`domains.teamMailboxRename.failure.${failure}`))).not.toBeNull();
    expect(onStale).toHaveBeenCalled();
    expect(onRenamed).not.toHaveBeenCalled();
    expect(mocks.addUserAlias).not.toHaveBeenCalled();
  });

  it("tells a backend without the rename apart from a missing team mailbox", async () => {
    mocks.renameTeamMailbox.mockRejectedValue(
      httpError(404, "POST /domains/example.com/team-mailboxes/sales/rename/marketing can not be found"));
    const { dialog, onRenamed, onStale } = renderDialog();
    typeNewName(dialog, "marketing");
    submit(dialog);

    expect(await within(dialog).findByText(/domains.teamMailboxRename.failure.unsupported/)).not.toBeNull();
    expect(onStale).not.toHaveBeenCalled();
    expect(onRenamed).not.toHaveBeenCalled();
  });
});
