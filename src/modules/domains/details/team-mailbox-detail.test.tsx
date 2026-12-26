// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
// The alias checkbox of the rename dialog measures itself
import "@/test/resize-observer";
import { AxiosError, AxiosHeaders } from "axios";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  toast: vi.fn(),
  userStatus: vi.fn(),
  navigate: vi.fn(),
  api: {
    renameTeamMailbox: vi.fn(),
    getTeamMailboxMembers: vi.fn(),
    addTeamMailboxMember: vi.fn(),
    removeTeamMailboxMember: vi.fn(),
    searchTeamMailboxDeletedMessages: vi.fn(),
    restoreTeamMailboxDeletedMessages: vi.fn(),
  },
}));

// The page header is covered by its own tests; only its actions (Expand all / Collapse all) matter here
vi.mock("@/components/custom/header", () => ({ default: ({ actions }: { actions?: ReactNode }) => actions ?? null }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("react-router", () => ({ useParams: () => ({ domain: "example.com", mailbox: "sales" }), useNavigate: () => mocks.navigate }));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/hooks/use-check-user-exists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-check-user-exists")>()),
  useCheckUserExists: mocks.userStatus,
}));
vi.mock("../api-client", () => mocks.api);
vi.mock("./team-mailbox-folders", () => ({ default: () => null }));
vi.mock("./team-mailbox-quota", () => ({ default: () => null }));
vi.mock("./team-mailbox-extra-senders", () => ({ default: () => null }));
vi.mock("./team-mailbox-mail-reception", () => ({ default: () => null }));
vi.mock("./team-mailbox-space", () => ({ default: () => null }));
vi.mock("@/modules/users/details/user-deleted-message-vault", () => ({ default: () => null }));
// The member links need a router, out of the scope of these tests
vi.mock("@/components/custom/user-link", () => ({ default: ({ address }: { address: string }) => address }));
vi.mock("@/modules/users/api-client", () => ({ addUserAlias: vi.fn().mockResolvedValue(undefined) }));

import TeamMailboxDetail from "./team-mailbox-detail";

const dialog = () => screen.getByRole("dialog");
const input = () => within(dialog()).getByLabelText("domains.teamMailbox.user") as HTMLInputElement;
const roleSelect = () => within(dialog()).getByLabelText("domains.teamMailbox.role") as HTMLSelectElement;
const addButton = () => within(dialog()).getByRole("button", { name: "common.add" }) as HTMLButtonElement;

// The + next to the section title opens the modal holding the add form
const typeMember = (user: string, status: UserExistsStatus) => {
  mocks.userStatus.mockReturnValue(status);
  render(<TeamMailboxDetail />);
  fireEvent.click(screen.getByTitle("domains.teamMailbox.addMember"));
  fireEvent.change(input(), { target: { value: user } });
};

const webAdminError = (message: string) =>
  new AxiosError("Request failed with status code 400", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 400,
    statusText: "Bad Request",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { statusCode: 400, type: "InvalidArgument", message, details: message },
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.api.getTeamMailboxMembers.mockResolvedValue([]);
  mocks.api.addTeamMailboxMember.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("team mailbox: Expand all / Collapse all", () => {
  it("also folds and unfolds the members section", async () => {
    render(<TeamMailboxDetail />);
    const members = () => screen.getByRole("button", { name: /domains.teamMailbox.members/ });
    expect(members().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(await screen.findByRole("button", { name: "common.collapseAll" }));
    await waitFor(() => expect(members().getAttribute("aria-expanded")).toBe("false"));

    fireEvent.click(screen.getByRole("button", { name: "common.expandAll" }));
    await waitFor(() => expect(members().getAttribute("aria-expanded")).toBe("true"));
  });
});

describe("team mailbox members: add a member", () => {
  it("adds an existing user typed in the modal of the + button, without confirmation", async () => {
    typeMember("alice@example.com", "exists");
    fireEvent.click(addButton());

    await waitFor(() =>
      expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledWith("example.com", "sales", "alice@example.com", "member")
    );
    expect(mocks.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the modal open with the typed user when the addition is refused", async () => {
    mocks.api.addTeamMailboxMember.mockRejectedValue(new Error("Not allowed"));
    typeMember("alice@example.com", "exists");
    fireEvent.click(addButton());

    expect(await within(dialog()).findByText("Not allowed")).not.toBeNull();
    expect(input().value).toBe("alice@example.com");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it.each<UserExistsStatus>(["invalid", "checking"])("disables Add while the user is %s", (status) => {
    typeMember("a@b@c", status);

    expect(addButton().disabled).toBe(true);
    fireEvent.submit(input());
    expect(mocks.api.addTeamMailboxMember).not.toHaveBeenCalled();
  });

  it("asks for confirmation before adding an unknown user", async () => {
    mocks.confirm.mockResolvedValue(true);
    typeMember("ghost@example.com", "not_found");
    fireEvent.click(addButton());

    await waitFor(() =>
      expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledWith("example.com", "sales", "ghost@example.com", "member")
    );
    expect(mocks.confirm.mock.calls[0][0].header).toBe("common.unknownUserTitle");
  });

  it("does not add an unknown user when the confirmation is cancelled", async () => {
    mocks.confirm.mockResolvedValue(false);
    typeMember("ghost@example.com", "not_found");
    fireEvent.click(addButton());

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.addTeamMailboxMember).not.toHaveBeenCalled();
    // Still there, to correct the address
    await waitFor(() => expect(addButton().disabled).toBe(false));
    expect(input().value).toBe("ghost@example.com");
  });

  it("shows the server message of a 400 refusing a member of another domain, the list unchanged", async () => {
    mocks.api.addTeamMailboxMember.mockRejectedValue(webAdminError("User bob@other.org does not belong to domain example.com"));
    typeMember("bob@other.org", "exists");
    fireEvent.click(addButton());

    expect(await within(dialog()).findByText("User bob@other.org does not belong to domain example.com")).not.toBeNull();
    expect(input().value).toBe("bob@other.org");
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.api.getTeamMailboxMembers).toHaveBeenCalledTimes(1);
    expect(screen.getByText("domains.teamMailbox.noMembers")).not.toBeNull();
  });

  it("resets the role to member after an addition", async () => {
    typeMember("alice@example.com", "exists");
    fireEvent.change(roleSelect(), { target: { value: "manager" } });
    fireEvent.click(addButton());

    await waitFor(() =>
      expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledWith("example.com", "sales", "alice@example.com", "manager")
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByTitle("domains.teamMailbox.addMember"));
    expect(roleSelect().value).toBe("member");
  });
});

const notFound = (message?: string) =>
  new AxiosError("Request failed with status code 404", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 404,
    statusText: "Not Found",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: message === undefined ? "" : { statusCode: 404, type: "notFound", message },
  });

describe("team mailbox members: a user with no account", () => {
  const unknownUser = 'domains.teamMailbox.unknownUser {"username":"ghost@example.com"}';
  const refuseGhost = async () => {
    mocks.confirm.mockResolvedValue(true);
    mocks.api.addTeamMailboxMember.mockRejectedValue(notFound("User ghost@example.com does not exist"));
    typeMember("ghost@example.com", "not_found");
    fireEvent.click(addButton());
    await within(dialog()).findByText(unknownUser);
  };

  it("tells, tied to the field, that only existing users can be added", () => {
    typeMember("", "idle");

    const hint = within(dialog()).getByText("domains.teamMailbox.existingUserHint");
    expect(input().getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("names the address refused by the 404 of the server, keeps it typed and adds no member", async () => {
    await refuseGhost();

    expect(within(dialog()).getByRole("alert").textContent).toBe(unknownUser);
    expect(within(dialog()).queryByText("common.userNotFound")).toBeNull();
    expect(within(dialog()).queryByText("common.serverMessage")).toBeNull();
    expect(input().value).toBe("ghost@example.com");
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.api.getTeamMailboxMembers).toHaveBeenCalledTimes(1);
  });

  it("makes no other PUT for the refused address: Add stays disabled until it changes", async () => {
    await refuseGhost();

    expect(addButton().disabled).toBe(true);
    fireEvent.submit(input());
    expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledTimes(1);

    mocks.userStatus.mockReturnValue("exists");
    fireEvent.change(input(), { target: { value: "alice@example.com" } });
    expect(within(dialog()).queryByText(unknownUser)).toBeNull();
    expect(addButton().disabled).toBe(false);
  });

  it("takes a 404 with no message as the user's when the user was found missing", async () => {
    mocks.confirm.mockResolvedValue(true);
    mocks.api.addTeamMailboxMember.mockRejectedValue(notFound());
    typeMember("ghost@example.com", "not_found");
    fireEvent.click(addButton());

    expect(await within(dialog()).findByText(unknownUser)).not.toBeNull();
  });

  it("shows the server message of a 404 for a missing team mailbox, not the user's", async () => {
    mocks.api.addTeamMailboxMember.mockRejectedValue(notFound("The requested team mailbox does not exists"));
    typeMember("alice@example.com", "exists");
    fireEvent.click(addButton());

    expect(await within(dialog()).findByText("The requested team mailbox does not exists")).not.toBeNull();
    expect(within(dialog()).queryByText(/teamMailbox\.unknownUser/)).toBeNull();
  });
});

describe("team mailbox members: user already a member", () => {
  const openWithManager = async (typed: string) => {
    mocks.api.getTeamMailboxMembers.mockResolvedValue([{ username: "charlotte@example.com", role: "manager" }]);
    mocks.userStatus.mockReturnValue("exists");
    render(<TeamMailboxDetail />);
    await screen.findByText("charlotte@example.com");
    fireEvent.click(screen.getByTitle("domains.teamMailbox.addMember"));
    fireEvent.change(input(), { target: { value: typed } });
  };
  const hint = () => within(dialog()).queryByText(/domains.teamMailbox.alreadyMember/)?.textContent;
  const submitButton = (name: string) => within(dialog()).getByRole("button", { name }) as HTMLButtonElement;

  it("tells the member and its role, and disables Add, when the role is unchanged", async () => {
    await openWithManager("Charlotte@Example.com");
    fireEvent.change(roleSelect(), { target: { value: "manager" } });

    expect(hint()).toContain("domains.teamMailbox.alreadyMember ");
    expect(hint()).toContain('"mailbox":"sales@example.com","role":"domains.teamMailbox.manager"');
    expect(within(dialog()).queryByText("common.userExists")).toBeNull();
    expect(submitButton("common.add").disabled).toBe(true);
  });

  it("turns Add into an announced role change when another role is picked", async () => {
    await openWithManager("charlotte@example.com");

    expect(hint()).toContain("domains.teamMailbox.alreadyMemberRoleChange");
    expect(hint()).toContain('"newRole":"domains.teamMailbox.member"');
    fireEvent.click(submitButton("domains.teamMailbox.changeRole"));

    await waitFor(() =>
      expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledWith("example.com", "sales", "charlotte@example.com", "member")
    );
    expect(mocks.toast).toHaveBeenCalledWith({
      title: `domains.teamMailbox.memberRoleChanged ${JSON.stringify({ username: "charlotte@example.com", role: "domains.teamMailbox.member" })}`,
    });
  });
});

describe("team mailbox members: member of another domain", () => {
  const hint = () => within(dialog()).queryByText(/domains.teamMailbox.otherDomainHint/);

  it("warns, tied to the field, that the server may refuse a user of another domain", () => {
    typeMember("bob@other.org", "exists");

    expect(hint()?.textContent).toBe('domains.teamMailbox.otherDomainHint {"domain":"example.com"}');
    expect(input().getAttribute("aria-describedby")?.split(" ")).toContain(hint()?.id);
    // Cross-domain sharing may be enabled: the operator can still try
    expect(addButton().disabled).toBe(false);
  });

  it.each(["alice@example.com", "alice@EXAMPLE.com", "alice"])("does not warn for %s", (user) => {
    typeMember(user, "exists");

    expect(hint()).toBeNull();
    expect(input().getAttribute("aria-describedby")).toBe(within(dialog()).getByText("domains.teamMailbox.existingUserHint").id);
    // The room of the warning stays: the Role field and the buttons do not move when it shows up
    expect(dialog().querySelector("[data-reserved-text]")?.getAttribute("data-reserved-text"))
      .toBe('domains.teamMailbox.otherDomainHint {"domain":"example.com"}');
  });

  it("does not warn for an input that is no user name, only invalid", () => {
    typeMember("a@b@c", "invalid");

    expect(hint()).toBeNull();
    expect(addButton().disabled).toBe(true);
  });
});

describe("team mailbox members: row buttons", () => {
  it("names each remove button after its member, the tooltip staying short", async () => {
    mocks.api.getTeamMailboxMembers.mockResolvedValue([
      { username: "charlotte@example.com", role: "manager" },
      { username: "ghost@example.com", role: "member" },
    ]);
    render(<TeamMailboxDetail />);

    const buttons = await screen.findAllByRole("button", { name: /^domains\.teamMailbox\.removeMemberNamed / });
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      `domains.teamMailbox.removeMemberNamed ${JSON.stringify({ item: "charlotte@example.com" })}`,
      `domains.teamMailbox.removeMemberNamed ${JSON.stringify({ item: "ghost@example.com" })}`,
    ]);
    expect(buttons.map((button) => button.getAttribute("title"))).toEqual([
      "domains.teamMailbox.removeMemberTooltip",
      "domains.teamMailbox.removeMemberTooltip",
    ]);
  });
});

describe("team mailbox members: read-only reader role", () => {
  const roleDescription = () => document.getElementById(roleSelect().getAttribute("aria-describedby")!)?.textContent;

  it("offers Reader next to Member and Manager, Member staying the default", () => {
    typeMember("alice@example.com", "exists");

    expect(Array.from(roleSelect().options).map((option) => option.value)).toEqual(["member", "manager", "reader"]);
    expect(roleSelect().value).toBe("member");
  });

  it("explains the picked role under the selector", () => {
    typeMember("alice@example.com", "exists");

    expect(roleDescription()).toBe("domains.teamMailbox.roleDescriptions.member");
    fireEvent.change(roleSelect(), { target: { value: "reader" } });
    expect(roleDescription()).toBe("domains.teamMailbox.roleDescriptions.reader");
  });

  it("adds a reader", async () => {
    typeMember("alice@example.com", "exists");
    fireEvent.change(roleSelect(), { target: { value: "reader" } });
    fireEvent.click(addButton());

    await waitFor(() =>
      expect(mocks.api.addTeamMailboxMember).toHaveBeenCalledWith("example.com", "sales", "alice@example.com", "reader")
    );
  });

  it("shows a reader with its label, and an unknown role as sent by the server", async () => {
    mocks.api.getTeamMailboxMembers.mockResolvedValue([
      { username: "alice@example.com", role: "reader" },
      { username: "bob@example.com", role: "auditor" },
    ]);
    render(<TeamMailboxDetail />);

    expect(await screen.findByText("(domains.teamMailbox.reader)")).not.toBeNull();
    expect(screen.getByText("(auditor)")).not.toBeNull();
  });
});

describe("team mailbox: rename", () => {
  it("moves to the page of the new name, in place of the old one", async () => {
    mocks.api.renameTeamMailbox.mockResolvedValue(undefined);
    render(<TeamMailboxDetail />);

    fireEvent.click(screen.getByTitle("domains.teamMailboxRename.tooltip"));
    fireEvent.change(within(dialog()).getByLabelText("domains.teamMailboxRename.newName"), { target: { value: "marketing" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "domains.teamMailboxRename.submit" }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/domains/domain/example.com/team-mailbox/marketing", { replace: true }));
    expect(mocks.api.renameTeamMailbox).toHaveBeenCalledWith("example.com", "sales", "marketing");
  });
});
