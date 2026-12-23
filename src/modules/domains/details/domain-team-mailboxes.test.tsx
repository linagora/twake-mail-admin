// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AxiosError, AxiosHeaders } from "axios";
// The alias checkbox of the rename dialog measures itself
import "@/test/resize-observer";

const mocks = vi.hoisted(() => ({
  api: {
    getTeamMailboxes: vi.fn(),
    createTeamMailbox: vi.fn(),
    deleteTeamMailbox: vi.fn(),
    renameTeamMailbox: vi.fn(),
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("../api-client", () => mocks.api);
vi.mock("@/modules/users/api-client", () => ({ addUserAlias: vi.fn().mockResolvedValue(undefined) }));

import DomainTeamMailboxes from "./domain-team-mailboxes";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.api.getTeamMailboxes.mockResolvedValue([{ name: "sales", emailAddress: "sales@example.com" }]);
});

afterEach(cleanup);

describe("domain team mailboxes: row heading", () => {
  it("separates the counter, the name and the address in the text read by assistive technologies", async () => {
    render(
      <MemoryRouter>
        <DomainTeamMailboxes domain="example.com" defaultOpen />
      </MemoryRouter>
    );

    const heading = await screen.findByRole("heading", { level: 4 });
    expect(heading.textContent).toBe("1/ sales — sales@example.com");
  });
});

describe("domain team mailboxes: add", () => {
  it("opens the section and creates the team mailbox named in the modal of the + button", async () => {
    mocks.api.createTeamMailbox.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <DomainTeamMailboxes domain="example.com" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTitle("domains.teamMailboxes.addTooltip"));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("domains.teamMailboxes.nameLabel");
    expect(document.activeElement).toBe(name);
    fireEvent.change(name, { target: { value: "support" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.add" }));

    expect(await screen.findByRole("heading", { level: 4 })).not.toBeNull();
    await waitFor(() => expect(mocks.api.createTeamMailbox).toHaveBeenCalledWith("example.com", "support"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says a team mailbox already listed exists instead of announcing its creation", async () => {
    render(
      <MemoryRouter>
        <DomainTeamMailboxes domain="example.com" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTitle("domains.teamMailboxes.addTooltip"));
    const dialog = screen.getByRole("dialog");
    await screen.findByText("sales@example.com");
    fireEvent.change(within(dialog).getByLabelText("domains.teamMailboxes.nameLabel"), { target: { value: " sales " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.add" }));

    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      `domains.teamMailboxes.alreadyExists ${JSON.stringify({ name: "sales" })}`
    );
    expect(mocks.api.createTeamMailbox).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  const openAddDialog = () => {
    render(
      <MemoryRouter>
        <DomainTeamMailboxes domain="example.com" />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByTitle("domains.teamMailboxes.addTooltip"));
    return screen.getByRole("dialog");
  };

  const nameField = (dialog: HTMLElement) =>
    within(dialog).getByLabelText("domains.teamMailboxes.nameLabel") as HTMLInputElement;

  const typeName = (dialog: HTMLElement, value: string) => fireEvent.change(nameField(dialog), { target: { value } });

  const addButton = (dialog: HTMLElement) =>
    within(dialog).getByRole("button", { name: "common.add" }) as HTMLButtonElement;

  const withMax = (key: string) => `${key} ${JSON.stringify({ max: 190 })}`;

  it.each([
    [".", "dotName"],
    ["..", "dotName"],
    ["#sales", "leadingHash"],
    ["sales team", "invalidCharacters"],
    ["sales.team", "invalidCharacters"],
    ["a".repeat(191), "tooLong"],
  ])("refuses %s inline and disables Add without sending it", (name, problem) => {
    const dialog = openAddDialog();
    typeName(dialog, name);

    expect(within(dialog).getByRole("alert").textContent).toBe(withMax(`domains.teamMailboxes.nameProblem.${problem}`));
    expect(nameField(dialog).getAttribute("aria-invalid")).toBe("true");
    expect(addButton(dialog).disabled).toBe(true);
    fireEvent.submit(addButton(dialog).closest("form")!);
    expect(mocks.api.createTeamMailbox).not.toHaveBeenCalled();
  });

  it("accepts a 190 characters name with # inside it, and counts its characters", async () => {
    mocks.api.createTeamMailbox.mockResolvedValue(undefined);
    const name = `a#${"b".repeat(188)}`;
    const dialog = openAddDialog();
    typeName(dialog, name);

    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(within(dialog).getByText("190 / 190")).not.toBeNull();
    expect(addButton(dialog).disabled).toBe(false);
    fireEvent.click(addButton(dialog));

    await waitFor(() => expect(mocks.api.createTeamMailbox).toHaveBeenCalledWith("example.com", name));
  });

  it("describes the allowed names under the field", () => {
    const dialog = openAddDialog();
    const hint = document.getElementById(nameField(dialog).getAttribute("aria-describedby")!);

    expect(hint?.textContent).toBe(withMax("domains.teamMailboxes.nameHint"));
  });

  it.each([400, 500])("shows the server message of a %i in the modal, which keeps the typed name", async (status) => {
    const message = "Invalid team mailbox name";
    mocks.api.createTeamMailbox.mockRejectedValue(
      new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", undefined, undefined, {
        status,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { statusCode: status, type: "InvalidArgument", message, details: null },
      })
    );
    const dialog = openAddDialog();
    typeName(dialog, "support");
    fireEvent.click(addButton(dialog));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(message);
    expect(screen.getByRole("dialog")).not.toBeNull();
    expect(nameField(dialog).value).toBe("support");
  });
});

describe("domain team mailboxes: rename", () => {
  it("names the row button after its team mailbox, and moves its contact to the new address", async () => {
    mocks.api.renameTeamMailbox.mockResolvedValue(undefined);
    const onChanged = vi.fn();
    render(
      <MemoryRouter>
        <DomainTeamMailboxes domain="example.com" defaultOpen onChanged={onChanged} />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByLabelText('domains.teamMailboxRename.named {"item":"sales@example.com"}'));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("domains.teamMailboxRename.newName"), { target: { value: "marketing" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "domains.teamMailboxRename.submit" }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith({ removed: "sales@example.com", added: "marketing@example.com" }));
    expect(mocks.api.renameTeamMailbox).toHaveBeenCalledWith("example.com", "sales", "marketing");
    await waitFor(() => expect(mocks.api.getTeamMailboxes).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
