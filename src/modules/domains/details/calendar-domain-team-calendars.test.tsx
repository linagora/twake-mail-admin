// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options?.email ? `${key} ${options.email}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => async () => false }));
const typedUserStatus = vi.hoisted(() => ({ value: "idle" }));
vi.mock("@/hooks/use-check-user-exists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-check-user-exists")>()),
  useCheckUserExists: () => typedUserStatus.value,
}));
const createTeamCalendar = vi.hoisted(() => vi.fn());
const updateTeamCalendar = vi.hoisted(() => vi.fn());
const updateTeamCalendarMembers = vi.hoisted(() => vi.fn());
vi.mock("../api-client", () => ({
  getTeamCalendars: async () => [{
    id: "sales", domainId: "1", domainName: "example.com", name: "sales", displayName: "Sales", creation: "", updated: "",
  }],
  getTeamCalendarMembers: async () => [{ username: "alice@example.com", role: "member", davRight: "" }],
  getTeamCalendarEventCount: async () => ({ count: 0 }),
  createTeamCalendar,
  updateTeamCalendar,
  deleteTeamCalendar: vi.fn(),
  updateTeamCalendarMembers,
  exportTeamCalendar: vi.fn(),
  importTeamCalendar: vi.fn(),
  setTeamCalendarPublicRight: vi.fn(),
}));

import CalendarDomainTeamCalendars from "./calendar-domain-team-calendars";

afterEach(() => {
  cleanup();
  typedUserStatus.value = "idle";
});

async function openSection() {
  render(<CalendarDomainTeamCalendars domain="example.com" defaultOpen />);
  await screen.findByText("Sales");
}

describe("team calendars: field labels", () => {
  it.each(["domains.teamCalendars.nameLabel", "domains.teamCalendars.displayNameLabel"])(
    "names the %s field of the creation form",
    async (label) => {
      await openSection();
      fireEvent.click(screen.getByTitle("domains.teamCalendars.addTooltip"));

      expect(screen.getByLabelText(label, { exact: false }).tagName).toBe("INPUT");
    },
  );

  it("names the role selects and the add button of the members dialog", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));

    expect(await screen.findByRole("combobox", { name: "domains.teamCalendars.members.roleOf alice@example.com" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "domains.teamCalendars.members.email" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "domains.teamCalendars.members.role" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "domains.teamCalendars.members.add" })).toBeTruthy();
  });

  it("names the remove button of an existing member after the member, also once its removal is staged", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));

    fireEvent.click(await screen.findByRole("button", { name: "domains.teamCalendars.members.removeMember alice@example.com" }));

    expect(screen.getByRole("button", { name: "domains.teamCalendars.members.undoRemoveMember alice@example.com" })).toBeTruthy();
  });

  it("names the remove button of each staged addition after its member", async () => {
    typedUserStatus.value = "exists";
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));
    const email = await screen.findByRole("combobox", { name: "domains.teamCalendars.members.email" });
    ["bob@example.com", "carol@example.com"].forEach((address) => {
      fireEvent.change(email, { target: { value: address } });
      fireEvent.click(screen.getByRole("button", { name: "domains.teamCalendars.members.add" }));
    });

    expect(screen.getByRole("button", { name: "domains.teamCalendars.members.removeMember bob@example.com" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "domains.teamCalendars.members.removeMember carol@example.com" })).toBeTruthy();
  });

  it("lets the add row of the members dialog wrap so it fits a phone-width dialog", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));

    const email = await screen.findByRole("combobox", { name: "domains.teamCalendars.members.email" });
    expect(email.parentElement!.parentElement!.className).toContain("flex-wrap");
    // The shrinking is on the wrapper that anchors its suggestions
    expect(email.parentElement!.className).toContain("min-w-0");
  });
});

describe("team calendars: members dialog", () => {
  it("counts the members of each team calendar on its row, the chip opening the dialog", async () => {
    await openSection();
    const chip = await screen.findByRole("button", { name: /domains.teamCalendars.membersCount/ });
    fireEvent.click(chip);
    expect(await screen.findByRole("dialog")).not.toBeNull();
  });

  it("separates the number, name, display name and members chip of a row by spaces, so its heading reads as words", async () => {
    await openSection();
    await screen.findByRole("button", { name: /domains.teamCalendars.membersCount/ });

    expect(screen.getByRole("heading", { level: 4 }).textContent).toBe("1/ sales Sales domains.teamCalendars.membersCount");
  });

  it("describes the role picked for a new member, as the description of its select", async () => {
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));
    const role = await screen.findByRole("combobox", { name: "domains.teamCalendars.members.role" });
    const hint = () => document.getElementById(role.getAttribute("aria-describedby")!)!.textContent;

    expect(hint()).toBe("domains.teamCalendars.members.roleHints.viewer");
    fireEvent.change(role, { target: { value: "manager" } });
    expect(hint()).toBe("domains.teamCalendars.members.roleHints.manager");
  });

  it("closes once the changes are saved", async () => {
    updateTeamCalendarMembers.mockResolvedValue(undefined);
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));
    const role = await screen.findByRole("combobox", { name: "domains.teamCalendars.members.roleOf alice@example.com" });
    fireEvent.change(role, { target: { value: "manager" } });
    fireEvent.click(screen.getByRole("button", { name: "domains.teamCalendars.members.apply" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(updateTeamCalendarMembers).toHaveBeenCalled();
  });
});

describe("team calendars: member of another domain", () => {
  async function typeNewMember(username: string) {
    typedUserStatus.value = "exists";
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));
    const email = await screen.findByRole("combobox", { name: "domains.teamCalendars.members.email" });
    fireEvent.change(email, { target: { value: username } });
  }

  const addButton = () => screen.getByRole("button", { name: "domains.teamCalendars.members.add" }) as HTMLButtonElement;
  const applyButton = () => screen.getByRole("button", { name: "domains.teamCalendars.members.apply" }) as HTMLButtonElement;

  it("refuses an existing user of another domain: no Add, no User exists, Apply blocked", async () => {
    await typeNewMember("bob@other.org");

    expect(screen.getByText("domains.teamCalendars.members.otherDomain")).not.toBeNull();
    expect(screen.queryByText("common.userExists")).toBeNull();
    expect(addButton().disabled).toBe(true);
    expect(applyButton().disabled).toBe(true);
  });

  it("never sends a typed user of another domain on Apply", async () => {
    updateTeamCalendarMembers.mockReset().mockResolvedValue(undefined);
    await typeNewMember("bob@other.org");
    fireEvent.change(screen.getByRole("combobox", { name: "domains.teamCalendars.members.roleOf alice@example.com" }), { target: { value: "manager" } });
    fireEvent.click(applyButton());

    expect(updateTeamCalendarMembers).not.toHaveBeenCalled();
  });

  it("accepts a user of the domain whatever the case of its domain part", async () => {
    await typeNewMember("Bob@Example.COM");

    expect(screen.queryByText("domains.teamCalendars.members.otherDomain")).toBeNull();
    expect(screen.getByText("common.userExists")).not.toBeNull();
    expect(addButton().disabled).toBe(false);
  });

  it("tells an ill-formed address is invalid, not of another domain", async () => {
    typedUserStatus.value = "invalid";
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.members.tooltip"));
    fireEvent.change(await screen.findByRole("combobox", { name: "domains.teamCalendars.members.email" }), { target: { value: "a@b@c" } });

    expect(screen.getByText("common.invalidUsername")).not.toBeNull();
    expect(screen.queryByText("domains.teamCalendars.members.otherDomain")).toBeNull();
  });
});

describe("team calendars: creation modal", () => {
  it("opens the closed section and a modal from the +, then creates the team calendar and closes", async () => {
    createTeamCalendar.mockResolvedValue(undefined);
    render(<CalendarDomainTeamCalendars domain="example.com" />);

    fireEvent.click(screen.getByTitle("domains.teamCalendars.addTooltip"));
    const dialog = await screen.findByRole("dialog", { name: "domains.teamCalendars.newTitle" });
    expect(await screen.findByText("Sales")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("domains.teamCalendars.nameLabel", { exact: false }), { target: { value: "support" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.create" }));

    await vi.waitFor(() => expect(createTeamCalendar).toHaveBeenCalledWith("example.com", { name: "support", displayName: "support" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the modal open with the typed values and shows the refusal in it", async () => {
    createTeamCalendar.mockRejectedValue(new Error("Already exists"));
    await openSection();

    fireEvent.click(screen.getByTitle("domains.teamCalendars.addTooltip"));
    const dialog = await screen.findByRole("dialog", { name: "domains.teamCalendars.newTitle" });
    const name = within(dialog).getByLabelText("domains.teamCalendars.nameLabel", { exact: false });
    fireEvent.change(name, { target: { value: "support" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.create" }));

    expect((await within(dialog).findByRole("alert")).textContent).toContain("Already exists");
    expect(name).toHaveProperty("value", "support");
  });
});

describe("team calendars: names the side service refuses", () => {
  const hintOf = (field: HTMLElement) => document.getElementById(field.getAttribute("aria-describedby")!)!.textContent;

  const openCreation = async () => {
    createTeamCalendar.mockReset().mockResolvedValue(undefined);
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.addTooltip"));
    const dialog = await screen.findByRole("dialog", { name: "domains.teamCalendars.newTitle" });
    return {
      name: within(dialog).getByLabelText("domains.teamCalendars.nameLabel", { exact: false }),
      displayName: within(dialog).getByLabelText("domains.teamCalendars.displayNameLabel", { exact: false }),
      create: within(dialog).getByRole("button", { name: "common.create" }) as HTMLButtonElement,
    };
  };

  it.each(["support\tteam", "support\u0007"])("says why the name %j is refused and keeps Create disabled", async (value) => {
    const { name, create } = await openCreation();
    fireEvent.change(name, { target: { value } });
    fireEvent.click(create);

    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(hintOf(name)).toBe("domains.calendarName.controlCharacters");
    expect(create.disabled).toBe(true);
    expect(createTeamCalendar).not.toHaveBeenCalled();
  });

  it("says why a display name with a control character is refused and keeps Create disabled", async () => {
    const { name, displayName, create } = await openCreation();
    fireEvent.change(name, { target: { value: "support" } });
    fireEvent.change(displayName, { target: { value: "Support\u0000" } });
    fireEvent.click(create);

    expect(hintOf(displayName)).toBe("domains.calendarName.controlCharacters");
    expect(create.disabled).toBe(true);
    expect(createTeamCalendar).not.toHaveBeenCalled();
  });

  it("says a name of spaces only is blank, but takes a blank display name for the name", async () => {
    const { name, displayName, create } = await openCreation();
    fireEvent.change(name, { target: { value: "  " } });
    fireEvent.change(displayName, { target: { value: "  " } });

    expect(hintOf(name)).toBe("domains.calendarName.blank");
    expect(hintOf(displayName)).toBe("");
    expect(create.disabled).toBe(true);
  });

  it("creates a team calendar whose display name has accents and an emoji", async () => {
    const { name, displayName, create } = await openCreation();
    fireEvent.change(name, { target: { value: "support" } });
    fireEvent.change(displayName, { target: { value: "Équipe support 🚀" } });
    fireEvent.click(create);

    await vi.waitFor(() => expect(createTeamCalendar).toHaveBeenCalledWith("example.com", { name: "support", displayName: "Équipe support 🚀" }));
  });

  it.each([["Sales\tteam", "domains.calendarName.controlCharacters"], ["   ", "domains.calendarName.blank"]])(
    "says why the new display name %j of a renamed team calendar is refused and keeps Save disabled",
    async (value, hint) => {
      updateTeamCalendar.mockReset();
      await openSection();
      fireEvent.click(screen.getByTitle("domains.teamCalendars.editTooltip"));
      const field = screen.getByRole("textbox", { name: "domains.teamCalendars.displayNameLabel" });
      fireEvent.change(field, { target: { value } });
      fireEvent.keyDown(field, { key: "Enter" });
      const save = screen.getByTitle("common.save") as HTMLButtonElement;

      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(hintOf(field)).toBe(hint);
      expect(save.disabled).toBe(true);
      expect(updateTeamCalendar).not.toHaveBeenCalled();
    },
  );

  it("renames a team calendar with accents and an emoji", async () => {
    updateTeamCalendar.mockReset().mockResolvedValue(undefined);
    await openSection();
    fireEvent.click(screen.getByTitle("domains.teamCalendars.editTooltip"));
    fireEvent.change(screen.getByRole("textbox", { name: "domains.teamCalendars.displayNameLabel" }), { target: { value: "Ventes 🎯" } });
    fireEvent.click(screen.getByTitle("common.save"));

    await vi.waitFor(() => expect(updateTeamCalendar).toHaveBeenCalledWith("example.com", "sales", { displayName: "Ventes 🎯" }));
  });
});

describe("team calendars: phone layout", () => {
  it("wraps the actions under the name and display name instead of truncating them", async () => {
    await openSection();

    const heading = screen.getByText("Sales").closest("h4")!;
    const nameBlock = heading.parentElement!;
    expect(nameBlock.parentElement!.className).toContain("flex-wrap");
    expect(nameBlock.className).toContain("min-w-48");
    expect(heading.className).toContain("break-words");
    expect(heading.className).not.toContain("truncate");
  });
});
