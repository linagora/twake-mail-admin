// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@/test/resize-observer";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  toast: vi.fn(),
  userStatus: vi.fn(),
  api: {
    getDelegatedUsers: vi.fn(),
    addDelegatedUser: vi.fn(),
    removeDelegatedUser: vi.fn(),
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/hooks/use-check-user-exists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-check-user-exists")>()),
  useCheckUserExists: mocks.userStatus,
}));
vi.mock("../api-client", () => mocks.api);
vi.mock("@/components/custom/user-link", () => ({ default: ({ address }: { address: string }) => <span>{address}</span> }));

import UserDelegation from "./user-delegation";

const BOB = "bob@example.com";
const ALICE = "alice@example.com";

const typeDelegatedUser = async (user: string, status: UserExistsStatus) => {
  mocks.userStatus.mockReturnValue(status);
  render(<UserDelegation username={BOB} />);
  fireEvent.click(screen.getByTitle("users.delegation.addTooltip"));
  fireEvent.change(await screen.findByPlaceholderText("users.delegation.placeholder"), { target: { value: user } });
};

const addButton = () => screen.getByRole("button", { name: "common.add" }) as HTMLButtonElement;
const field = () => screen.getByPlaceholderText("users.delegation.placeholder") as HTMLInputElement;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.api.getDelegatedUsers.mockResolvedValue([]);
  mocks.api.addDelegatedUser.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe("user delegation: add a delegated user", () => {
  it("opens the section and a modal from the +, and adds an existing user without confirmation", async () => {
    await typeDelegatedUser(ALICE, "exists");

    const dialog = screen.getByRole("dialog");
    expect(screen.getByText("users.delegation.title").closest("button")?.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("common.userExists")).toBeTruthy();
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.api.addDelegatedUser).toHaveBeenCalledWith(BOB, ALICE, undefined));
    expect(mocks.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    expect(mocks.toast).toHaveBeenCalledWith({ title: "users.delegation.added" });
  });

  it("keeps the modal open with the typed user when the delegation is refused", async () => {
    mocks.api.addDelegatedUser.mockRejectedValue(new Error("Forbidden"));
    await typeDelegatedUser(ALICE, "exists");
    fireEvent.click(addButton());

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(field().value).toBe(ALICE);
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("refuses to delegate the user to themself", async () => {
    await typeDelegatedUser(" BOB@example.com ", "exists");

    expect(screen.getByText("users.delegation.selfDelegation")).toBeTruthy();
    expect(addButton().disabled).toBe(true);
    fireEvent.submit(field().closest("form")!);
    expect(mocks.api.addDelegatedUser).not.toHaveBeenCalled();
  });

  it("refuses a user already delegated, whatever the case", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE }]);
    await typeDelegatedUser(" Alice@Example.com ", "exists");

    expect(
      await screen.findByText(`users.delegation.alreadyDelegated ${JSON.stringify({ delegatedUser: "Alice@Example.com", username: BOB })}`),
    ).toBeTruthy();
    expect(screen.queryByText("common.userExists")).toBeNull();
    expect(addButton().disabled).toBe(true);
    fireEvent.submit(field().closest("form")!);
    expect(mocks.api.addDelegatedUser).not.toHaveBeenCalled();
  });

  it.each<UserExistsStatus>(["invalid", "checking"])("disables Add while the user is %s", async (status) => {
    await typeDelegatedUser("not an email", status);

    expect(addButton().disabled).toBe(true);
  });

  it("asks for confirmation before delegating to an unknown user", async () => {
    mocks.confirm.mockResolvedValue(true);
    await typeDelegatedUser("ghost@example.com", "not_found");
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.api.addDelegatedUser).toHaveBeenCalledWith(BOB, "ghost@example.com", undefined));
    expect(mocks.confirm.mock.calls[0][0].header).toBe("users.delegation.unknownUserTitle");
  });

  it("does not delegate to an unknown user when the confirmation is cancelled", async () => {
    mocks.confirm.mockResolvedValue(false);
    await typeDelegatedUser("ghost@example.com", "not_found");
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.addDelegatedUser).not.toHaveBeenCalled();
    await waitFor(() => expect(addButton().disabled).toBe(false));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(field().value).toBe("ghost@example.com");
  });
});

describe("user delegation: a long address fits a phone screen", () => {
  it("lets the description break inside the user's address", async () => {
    render(<UserDelegation username="a.very.long.qa.address.for.the.bar@example.com" />);
    fireEvent.click(screen.getByText("users.delegation.title"));

    const description = await screen.findByText(/^users\.delegation\.description/);
    expect(description.className).toContain("[overflow-wrap:anywhere]");
  });
});

describe("user delegation: remove buttons", () => {
  it("names each remove button after its delegated user", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE }, { username: "emma@example.com" }]);
    render(<UserDelegation username={BOB} />);
    fireEvent.click(screen.getByText("users.delegation.title"));

    const named = (item: string) => `users.delegation.removeNamed ${JSON.stringify({ item })}`;
    expect(await screen.findByRole("button", { name: named(ALICE) })).not.toBeNull();
    expect(screen.getByRole("button", { name: named("emma@example.com") }).getAttribute("title")).toBe("users.delegation.removeTooltip");
  });
});

describe("user delegation: sending mode", () => {
  const sendAsBox = () => screen.getByRole("checkbox");
  const modeOf = (item: string) => screen.findByRole("combobox", { name: `users.delegation.sendModeOf ${JSON.stringify({ item })}` });
  const openSection = () => {
    render(<UserDelegation username={BOB} />);
    fireEvent.click(screen.getByText("users.delegation.title"));
  };

  it("shows and changes how each delegated user sends", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "onBehalf" }]);
    mocks.api.getDelegatedUsers.mockResolvedValueOnce([{ username: ALICE, sendMode: "sendAs" }]);
    openSection();

    const select = (await modeOf(ALICE)) as HTMLSelectElement;
    expect(select.value).toBe("sendAs");
    fireEvent.change(select, { target: { value: "onBehalf" } });

    await waitFor(() => expect(mocks.api.addDelegatedUser).toHaveBeenCalledWith(BOB, ALICE, "onBehalf"));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "users.delegation.sendModeUpdated" }));
    // The initial load, the restriction read back, the refresh
    await waitFor(() => expect(mocks.api.getDelegatedUsers).toHaveBeenCalledTimes(3));
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("reports a change to sending on behalf the server did not apply", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "sendAs" }]);
    mocks.confirm.mockResolvedValue(false);
    openSection();

    fireEvent.change(await modeOf(ALICE), { target: { value: "onBehalf" } });

    await waitFor(() => expect(mocks.confirm.mock.calls[0]?.[0].header).toBe("users.delegation.restrictionIgnoredTitle"));
    expect(mocks.toast).not.toHaveBeenCalledWith({ title: "users.delegation.sendModeUpdated" });
    expect(mocks.api.removeDelegatedUser).not.toHaveBeenCalled();
  });

  it("reports a refused change of sending mode", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "sendAs" }]);
    mocks.api.addDelegatedUser.mockRejectedValue(new Error("Bad request"));
    openSection();

    fireEvent.change(await modeOf(ALICE), { target: { value: "onBehalf" } });

    await waitFor(() => expect(mocks.toast.mock.calls[0][0].title).toBe("users.delegation.errorUpdating"));
  });

  it("hides the sending mode of an older server listing bare addresses", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE }]);
    openSection();

    expect(await screen.findByText(ALICE)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.click(screen.getByTitle("users.delegation.addTooltip"));
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("adds a delegated user restricted to sending on behalf", async () => {
    await typeDelegatedUser(ALICE, "exists");
    expect(sendAsBox().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sendAsBox());
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.api.addDelegatedUser).toHaveBeenCalledWith(BOB, ALICE, "onBehalf"));
  });

  it("confirms a restriction to sending on behalf the server lists back", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValueOnce([]).mockResolvedValue([{ username: ALICE, sendMode: "onBehalf" }]);
    await typeDelegatedUser(ALICE, "exists");
    fireEvent.click(sendAsBox());
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "users.delegation.added" }));
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("does not claim a restriction an older server ignored, and offers to remove the delegation", async () => {
    mocks.confirm.mockResolvedValue(true);
    // The server answers 200 to `sendAs=false` then lists a bare address: ALICE can send as BOB
    mocks.api.getDelegatedUsers.mockResolvedValueOnce([]).mockResolvedValue([{ username: ALICE }]);
    await typeDelegatedUser(ALICE, "exists");
    fireEvent.click(sendAsBox());
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.api.removeDelegatedUser).toHaveBeenCalledWith(BOB, ALICE));
    const { header, message, destructive } = mocks.confirm.mock.calls[0][0];
    expect(header).toBe("users.delegation.restrictionIgnoredTitle");
    expect(message).toBe(`users.delegation.restrictionIgnored ${JSON.stringify({ delegatedUser: ALICE, username: BOB })}`);
    expect(destructive).toBe(true);
    expect(mocks.toast).not.toHaveBeenCalledWith({ title: "users.delegation.added" });
    expect(mocks.toast).toHaveBeenCalledWith({ title: "users.delegation.removed" });
  });

  it("keeps the unrestricted delegation when the operator declines to remove it", async () => {
    mocks.confirm.mockResolvedValue(false);
    mocks.api.getDelegatedUsers.mockResolvedValueOnce([]).mockResolvedValue([{ username: ALICE }]);
    await typeDelegatedUser(ALICE, "exists");
    fireEvent.click(sendAsBox());
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "users.delegation.addTooltip" })).toBeNull());
    expect(mocks.api.removeDelegatedUser).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalledWith({ title: "users.delegation.added" });
  });

  it("offers to update the sending mode of a user already delegated", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "sendAs" }]);
    await typeDelegatedUser(ALICE, "exists");

    expect(await screen.findByText(/^users\.delegation\.alreadyDelegatedSameMode/)).toBeTruthy();
    expect(addButton().disabled).toBe(true);
    fireEvent.click(sendAsBox());

    expect(screen.getByText(/^users\.delegation\.modeUpdate/)).toBeTruthy();
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "onBehalf" }]);
    fireEvent.click(screen.getByRole("button", { name: "users.delegation.update" }));
    await waitFor(() => expect(mocks.api.addDelegatedUser).toHaveBeenCalledWith(BOB, ALICE, "onBehalf"));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "users.delegation.sendModeUpdated" }));
  });

  it("refuses to restrict an unknown user", async () => {
    await typeDelegatedUser("ghost@example.com", "not_found");
    fireEvent.click(sendAsBox());

    expect(screen.getByText(/^users\.delegation\.unknownUserOnBehalf/)).toBeTruthy();
    expect(addButton().disabled).toBe(true);
  });

  it("warns about a delegated user of another domain", async () => {
    await typeDelegatedUser("carol@other.org", "exists");

    expect(screen.getByText("users.delegation.otherDomain")).toBeTruthy();
  });

  it("only tells an input that is no user name invalid, without the other-domain warning", async () => {
    await typeDelegatedUser("a@b@c", "invalid");

    expect(screen.getByText("common.invalidUsername")).toBeTruthy();
    expect(screen.queryByText("users.delegation.otherDomain")).toBeNull();
    expect(addButton().disabled).toBe(true);
  });

  it("keeps the room of the warnings hidden for a user of the domain, so the buttons do not move", async () => {
    await typeDelegatedUser("alice@example.com", "exists");

    expect(screen.queryByText("users.delegation.otherDomain")).toBeNull();
    const reserved = Array.from(document.querySelectorAll("[data-reserved-text]"))
      .map((room) => room.getAttribute("data-reserved-text"));
    expect(reserved).toEqual([expect.stringMatching(/^users\.delegation\.unknownUserOnBehalf/), "users.delegation.otherDomain"]);
  });

  it("tells that removing a user sending on behalf lifts the restriction", async () => {
    mocks.api.getDelegatedUsers.mockResolvedValue([{ username: ALICE, sendMode: "onBehalf" }]);
    mocks.confirm.mockResolvedValue(false);
    openSection();

    fireEvent.click(await screen.findByRole("button", { name: `users.delegation.removeNamed ${JSON.stringify({ item: ALICE })}` }));

    await waitFor(() => expect(mocks.confirm.mock.calls[0][0].message).toContain("users.delegation.removeLiftsRestriction"));
  });
});
