// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  userStatus: vi.fn(),
  api: {
    createUserAddressBook: vi.fn(),
    deleteUserAddressBook: vi.fn(),
    exportUserAddressBook: vi.fn(),
    getUserAddressBookContactCount: vi.fn(),
    getUserAddressBooks: vi.fn(),
    importUserAddressBook: vi.fn(),
    setUserAddressBookPublicRight: vi.fn(),
    updateUserAddressBook: vi.fn(),
    updateUserAddressBookInvitees: vi.fn(),
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options?.email ? `${key} ${options.email}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/hooks/use-check-user-exists", () => ({ useCheckUserExists: mocks.userStatus }));
vi.mock("../api-client", () => mocks.api);
// Unmocked, the registered users are fetched over real HTTP on the jsdom origin: whatever
// answers there (a non-array body on the CI agent) crashes the sharees of the next render
vi.mock("@/modules/registered-users/api-client", () => ({ getRegisteredUsers: async () => [] }));

import UserAddressBooks from "./user-address-books";

const ALICE = "alice@example.com";
const BOB = "bob@example.com";

const typeSharee = async (sharee: string, status: UserExistsStatus) => {
  mocks.userStatus.mockReturnValue(status);
  render(<UserAddressBooks username={ALICE} />);
  fireEvent.click(screen.getByText("users.addressBooks.title"));
  fireEvent.click(await screen.findByTitle("users.addressBooks.invitees.title"));
  fireEvent.change(shareeInput(), { target: { value: sharee } });
};

const shareeInput = () => screen.getByPlaceholderText("users.addressBooks.invitees.placeholder");

const stageButton = () => shareeInput().parentElement!.parentElement!.querySelector("button")!;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.api.getUserAddressBooks.mockResolvedValue({
    _embedded: {
      "dav:addressbook": [{ _links: { self: { href: "/addressbooks/abc/contacts.json" } }, "dav:name": "Contacts" }],
    },
  });
});

afterEach(cleanup);

describe("address book sharing: stage a sharee", () => {
  it("refuses to share the address book with its owner", async () => {
    await typeSharee(" ALICE@example.com ", "exists");

    expect(screen.getByText("users.addressBooks.invitees.isOwner")).toBeTruthy();
    expect(screen.queryByText("common.userExists")).toBeNull();
    expect(stageButton().disabled).toBe(true);
    fireEvent.keyDown(shareeInput(), { key: "Enter" });
    expect(screen.queryByText(ALICE)).toBeNull();
  });

  it("stages another existing user", async () => {
    await typeSharee(BOB, "exists");

    expect(screen.getByText("common.userExists")).toBeTruthy();
    expect(stageButton().disabled).toBe(false);
    fireEvent.click(stageButton());

    await waitFor(() => expect(screen.getByText(BOB)).toBeTruthy());
  });

  it("refuses an address that is no user", async () => {
    await typeSharee(BOB, "not_found");

    expect(screen.getByText("common.userNotFound")).toBeTruthy();
    expect(stageButton().disabled).toBe(true);
  });
});

describe("address book sharing: apply", () => {
  const applyButton = () => screen.getByText("users.addressBooks.invitees.apply").closest("button")!;

  it("sends the read/write code of the staged sharee", async () => {
    mocks.api.updateUserAddressBookInvitees.mockResolvedValue(undefined);
    await typeSharee(BOB, "exists");
    fireEvent.change(screen.getByLabelText("users.addressBooks.invitees.right"), { target: { value: "read-write" } });
    fireEvent.click(applyButton());

    await waitFor(() => expect(mocks.api.updateUserAddressBookInvitees).toHaveBeenCalledWith(ALICE, "contacts", {
      "dav:sharee": [{ "dav:href": `mailto:${BOB}`, "dav:share-access": 3 }],
    }));
    expect(mocks.toast).toHaveBeenCalledWith({ title: "users.addressBooks.invitees.updated" });
  });

  it("keeps the dialog and its staged sharee open with the server message on a refusal", async () => {
    mocks.api.updateUserAddressBookInvitees.mockRejectedValue(new Error("bob@example.com is not a user"));
    await typeSharee(BOB, "exists");
    fireEvent.click(stageButton());
    fireEvent.click(applyButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("users.addressBooks.invitees.errorUpdate");
    expect(alert.textContent).toContain("bob@example.com is not a user");
    expect(screen.getByText(BOB)).toBeTruthy();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

describe("address book dialogs: field labels", () => {
  const openSection = async () => {
    mocks.userStatus.mockReturnValue("idle");
    mocks.api.getUserAddressBookContactCount.mockResolvedValue({ count: 0 });
    mocks.api.getUserAddressBooks.mockResolvedValue({
      _embedded: {
        "dav:addressbook": [{
          "dav:name": "Friends",
          _links: { self: { href: "/addressbooks/bob/friends.json" } },
          invite: [{ href: "mailto:alice@example.com", principal: "principals/users/alice", access: 2 }],
        }],
      },
    });
    render(<UserAddressBooks username={BOB} />);
    fireEvent.click(screen.getByText("users.addressBooks.title"));
    await screen.findByText("Friends");
  };

  it.each(["users.addressBooks.name", "users.addressBooks.description"])(
    "names the %s field of the create dialog",
    async (label) => {
      await openSection();
      fireEvent.click(screen.getByTitle("users.addressBooks.createTitle"));

      expect(screen.getByLabelText(label, { exact: false }).tagName).toBe("INPUT");
    },
  );

  // jsdom does not submit a form on Enter: submitting the field's form is what the browser does then
  it("creates the address book on Enter in its name, closes and gives the focus back to the +", async () => {
    mocks.api.createUserAddressBook.mockResolvedValue(undefined);
    await openSection();
    const plus = screen.getByTitle("users.addressBooks.createTitle");
    plus.focus();
    fireEvent.click(plus);
    const name = screen.getByLabelText("users.addressBooks.name", { exact: false });
    fireEvent.change(name, { target: { value: "QA Book" } });
    fireEvent.submit(name.closest("form")!);

    await waitFor(() => expect(mocks.api.createUserAddressBook).toHaveBeenCalledWith(BOB, { "dav:name": "QA Book" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTitle("users.addressBooks.createTitle")));
  });

  it.each(["users.addressBooks.name", "users.addressBooks.description"])(
    "names the %s field of the edit dialog",
    async (label) => {
      await openSection();
      fireEvent.click(screen.getByTitle("users.addressBooks.editTitle"));

      expect(screen.getByLabelText(label, { exact: false }).tagName).toBe("INPUT");
    },
  );

  it("names the right selects and the add button of the sharing dialog", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("users.addressBooks.invitees.title"));

    expect(screen.getByRole("combobox", { name: "users.addressBooks.invitees.rightOf alice@example.com" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "users.addressBooks.invitees.email" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "users.addressBooks.invitees.right" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "users.addressBooks.invitees.add" })).toBeTruthy();
  });

  it("names the remove button of each sharee after the sharee, undo included", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("users.addressBooks.invitees.title"));

    fireEvent.click(screen.getByRole("button", { name: "users.addressBooks.invitees.removeInvitee alice@example.com" }));

    expect(screen.getByRole("button", { name: "users.addressBooks.invitees.undoRemoveInvitee alice@example.com" })).toBeTruthy();
  });

  it("names the remove button of a staged sharee after the sharee", async () => {
    await typeSharee(BOB, "exists");
    fireEvent.click(stageButton());

    expect(await screen.findByRole("button", { name: `users.addressBooks.invitees.removeInvitee ${BOB}` })).toBeTruthy();
  });

  it("lets the add row of the sharing dialog wrap so it fits a phone-width dialog", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("users.addressBooks.invitees.title"));

    const email = screen.getByRole("combobox", { name: "users.addressBooks.invitees.email" });
    expect(email.parentElement!.parentElement!.className).toContain("flex-wrap");
    // The shrinking is on the wrapper that anchors its suggestions
    expect(email.parentElement!.className).toContain("min-w-0");
  });
});

describe("address book shared with chip", () => {
  it("shows who an owned address book is shared with, as its Sharing dialog does", async () => {
    mocks.api.getUserAddressBooks.mockResolvedValue({
      _embedded: {
        "dav:addressbook": [
          {
            _links: { self: { href: "/addressbooks/abc/contacts.json" } },
            "dav:name": "Contacts",
            invite: [{ href: `mailto:${BOB}`, principal: "principals/users/bob", access: 2 }],
          },
          { _links: { self: { href: "/addressbooks/abc/private.json" } }, "dav:name": "Private" },
        ],
      },
    });
    render(<UserAddressBooks username={ALICE} />);
    fireEvent.click(screen.getByText("users.addressBooks.title"));

    const chips = await screen.findAllByRole("button", { name: "common.sharedWith" });
    expect(chips).toHaveLength(1);
    fireEvent.click(chips[0]);
    expect(await screen.findByPlaceholderText("users.addressBooks.invitees.placeholder")).not.toBeNull();
  });
});

describe("address book rows: long description", () => {
  it("wraps a description without spaces inside its row", async () => {
    const description = "D".repeat(2000);
    mocks.userStatus.mockReturnValue("idle");
    mocks.api.getUserAddressBookContactCount.mockResolvedValue({ count: 0 });
    mocks.api.getUserAddressBooks.mockResolvedValue({
      _embedded: {
        "dav:addressbook": [{
          "dav:name": "qa-long-desc",
          "carddav:description": description,
          _links: { self: { href: "/addressbooks/bob/qa.json" } },
        }],
      },
    });
    render(<UserAddressBooks username={BOB} />);
    fireEvent.click(screen.getByText("users.addressBooks.title"));

    expect((await screen.findByText(description)).className).toContain("[overflow-wrap:anywhere]");
  });
});
