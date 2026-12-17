// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      [key, options?.email, options?.domain, options?.name].filter(Boolean).join(" "),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const confirm = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => confirm }));
const typedUserStatus = vi.hoisted(() => ({ value: "idle" }));
vi.mock("@/hooks/use-check-user-exists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-check-user-exists")>()),
  useCheckUserExists: () => typedUserStatus.value,
}));
vi.mock("@/hooks/use-user-suggestions", () => ({ useUserSuggestions: () => [] }));
vi.mock("@/modules/registered-users/permissions", () => ({ useRegisteredUsersPermissions: () => ({ read: true }) }));
vi.mock("@/modules/registered-users/api-client", () => ({
  getRegisteredUsers: async () => [{ id: "u1", email: "alice@example.com" }],
}));

const PARTNERS = {
  _links: { self: { href: "/addressbooks/507f1f77/507f1f77.json" } },
  "dav:name": "Partners",
  "carddav:description": "Partner contacts",
  type: "team",
  acl: [
    { principal: "principals/users/u1", privilege: "{DAV:}read" },
    { principal: "{DAV:}authenticated", privilege: "{DAV:}read" },
  ],
};

const api = vi.hoisted(() => ({
  books: [] as unknown[],
  createTeamAddressBook: vi.fn(),
  updateTeamAddressBook: vi.fn(),
  deleteTeamAddressBook: vi.fn(),
  setTeamAddressBookPublicRight: vi.fn(),
  updateTeamAddressBookMembers: vi.fn(),
}));
vi.mock("../api-client", () => ({
  getTeamAddressBooks: async () => ({ _embedded: { "dav:addressbook": api.books } }),
  getTeamAddressBookContactCount: async () => ({ count: 805 }),
  exportTeamAddressBook: vi.fn(),
  importTeamAddressBook: vi.fn(),
  createTeamAddressBook: api.createTeamAddressBook,
  updateTeamAddressBook: api.updateTeamAddressBook,
  deleteTeamAddressBook: api.deleteTeamAddressBook,
  setTeamAddressBookPublicRight: api.setTeamAddressBookPublicRight,
  updateTeamAddressBookMembers: api.updateTeamAddressBookMembers,
}));

import CalendarDomainTeamAddressBooks from "./calendar-domain-team-address-books";

const LABELS = "domains.teamAddressBooks";

beforeEach(() => {
  api.books = [PARTNERS];
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  typedUserStatus.value = "idle";
});

async function openSection() {
  render(<CalendarDomainTeamAddressBooks domain="example.com" defaultOpen />);
  await screen.findByText("Partners");
}

const openMembers = async () => {
  await openSection();
  fireEvent.click(screen.getByTitle(`${LABELS}.members.tooltip`));
  return screen.findByRole("dialog");
};

describe("team address books: list", () => {
  it("shows the name, Team badge, visibility, description, contact count and members of each book", async () => {
    await openSection();

    expect(screen.getByText(`${LABELS}.badge`)).toBeTruthy();
    expect(screen.getByText(`${LABELS}.public`)).toBeTruthy();
    expect(screen.getByText("Partner contacts")).toBeTruthy();
    expect(await screen.findByText("805")).toBeTruthy();
    expect(await screen.findByRole("button", { name: new RegExp(`${LABELS}.membersCount`) })).toBeTruthy();
  });

  it("says when the domain has no team address book", async () => {
    api.books = [];
    render(<CalendarDomainTeamAddressBooks domain="example.com" defaultOpen />);

    expect(await screen.findByText(`${LABELS}.empty`)).toBeTruthy();
  });
});

describe("team address books: create and edit", () => {
  it("creates with the trimmed name and description, never an id", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle(`${LABELS}.addTooltip`));
    const dialog = await screen.findByRole("dialog");
    const create = within(dialog).getByRole("button", { name: "common.create" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText(`${LABELS}.nameLabel`, { exact: false }), { target: { value: " Customers " } });
    fireEvent.change(within(dialog).getByLabelText(`${LABELS}.descriptionLabel`), { target: { value: "Customer contacts" } });
    fireEvent.click(create);

    await waitFor(() => expect(api.createTeamAddressBook).toHaveBeenCalledWith(
      "example.com", { "dav:name": "Customers", "carddav:description": "Customer contacts" },
    ));
  });

  it("refuses a blank name", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle(`${LABELS}.addTooltip`));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(`${LABELS}.nameLabel`, { exact: false }), { target: { value: "   " } });

    expect((within(dialog).getByRole("button", { name: "common.create" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends only the changed fields", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle(`${LABELS}.editTooltip`));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(`${LABELS}.descriptionLabel`), { target: { value: "Our partners" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.save" }));

    await waitFor(() => expect(api.updateTeamAddressBook).toHaveBeenCalledWith(
      "example.com", "507f1f77", { "carddav:description": "Our partners" },
    ));
  });
});

describe("team address books: delete", () => {
  it("deletes once confirmed, the confirmation naming the book", async () => {
    confirm.mockResolvedValue(true);
    await openSection();
    fireEvent.click(screen.getByTitle(`${LABELS}.deleteTooltip`));

    await waitFor(() => expect(api.deleteTeamAddressBook).toHaveBeenCalledWith("example.com", "507f1f77"));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ message: `${LABELS}.deleteConfirm Partners`, destructive: true }));
  });
});

describe("team address books: visibility", () => {
  it("selects the current visibility and unpublishes with an empty right", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle(`${LABELS}.publicRight.publicTitle`));
    const dialog = await screen.findByRole("dialog");
    const [privateOption, publicOption] = within(dialog).getAllByRole("radio") as HTMLInputElement[];
    expect(publicOption.checked).toBe(true);

    fireEvent.click(privateOption);
    fireEvent.click(within(dialog).getByRole("button", { name: "common.save" }));

    await waitFor(() => expect(api.setTeamAddressBookPublicRight).toHaveBeenCalledWith("example.com", "507f1f77", ""));
  });
});

describe("team address books: members", () => {
  it("lists the members of the ACL by e-mail, each remove button naming its member", async () => {
    const dialog = await openMembers();

    expect(await within(dialog).findByRole("combobox", { name: `${LABELS}.members.rightOf alice@example.com` })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: `${LABELS}.members.removeMember alice@example.com` }));
    expect(within(dialog).getByRole("button", { name: `${LABELS}.members.undoRemoveMember alice@example.com` })).toBeTruthy();
  });

  it("warns about a user of another domain and does not add them", async () => {
    typedUserStatus.value = "exists";
    const dialog = await openMembers();
    fireEvent.change(within(dialog).getByRole("combobox", { name: `${LABELS}.members.email` }), { target: { value: "eve@other.org" } });

    expect(within(dialog).getByText(`${LABELS}.members.otherDomain example.com`)).toBeTruthy();
    expect((within(dialog).getByRole("button", { name: `${LABELS}.members.add` }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends the added member with its access code and the removed one with 4", async () => {
    typedUserStatus.value = "exists";
    const dialog = await openMembers();
    fireEvent.click(await within(dialog).findByRole("button", { name: `${LABELS}.members.removeMember alice@example.com` }));
    fireEvent.change(within(dialog).getByRole("combobox", { name: `${LABELS}.members.email` }), { target: { value: "bob@example.com" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: `${LABELS}.members.right` }), { target: { value: "administration" } });
    fireEvent.click(within(dialog).getByRole("button", { name: `${LABELS}.members.apply` }));

    await waitFor(() => expect(api.updateTeamAddressBookMembers).toHaveBeenCalledWith("example.com", "507f1f77", [
      { "dav:href": "mailto:bob@example.com", "dav:share-access": 5 },
      { "dav:href": "mailto:alice@example.com", "dav:share-access": 4 },
    ]));
  });

  it("keeps the dialog open with the server refusal", async () => {
    typedUserStatus.value = "exists";
    api.updateTeamAddressBookMembers.mockRejectedValue(new Error("Candidate member not found: bob@example.com"));
    const dialog = await openMembers();
    fireEvent.change(within(dialog).getByRole("combobox", { name: `${LABELS}.members.email` }), { target: { value: "bob@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: `${LABELS}.members.apply` }));

    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBe(dialog);
  });
});
