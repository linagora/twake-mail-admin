// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Resource } from "../types";

const api = vi.hoisted(() => ({
  getResources: vi.fn(),
  createResource: vi.fn(),
  deleteResource: vi.fn(),
  getResourceEventCount: vi.fn(),
  exportResource: vi.fn(),
  importResource: vi.fn(),
  setResourcePublicRight: vi.fn(),
}));

vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => async () => true }));
const userStatus = vi.hoisted(() => ({ byUser: {} as Record<string, string> }));
vi.mock("@/hooks/use-check-user-exists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-check-user-exists")>()),
  useCheckUserExists: (user: string) => userStatus.byUser[user.trim()] ?? "idle",
}));
vi.mock("../api-client", () => api);

import CalendarDomainResources from "./calendar-domain-resources";

const resource = (id: string, name: string | null): Resource => ({
  id,
  name,
  deleted: false,
  description: "",
  icon: "projector",
  domain: "open-paas.org",
  creator: "alice@open-paas.org",
  administrators: [],
});

beforeEach(() => {
  api.getResources.mockReset();
  api.createResource.mockReset();
  userStatus.byUser = {};
});

afterEach(() => {
  cleanup();
});

describe("CalendarDomainResources", () => {
  it("lists a resource without a name under its ID, sorted with the named ones", async () => {
    api.getResources.mockResolvedValue([
      resource("room-2", "QA Room 2"),
      resource("abc-nameless", null),
    ]);
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["abc-nameless", "QA Room 2"]);
  });

  it("shows who administers a resource, the chip opening the resource page", async () => {
    api.getResources.mockResolvedValue([
      { ...resource("room-2", "QA Room 2"), administrators: [{ email: "bob@open-paas.org" }] },
      resource("room-3", "QA Room 3"),
    ]);
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    const chip = await screen.findByRole("link", { name: /domains.calendarResources.administeredBy/ });
    expect(chip.getAttribute("href")).toBe("/domains/domain/open-paas.org/resource/room-2");
    // No chip for a resource without administrators
    expect(screen.getAllByRole("link", { name: /domains.calendarResources.administeredBy/ })).toHaveLength(1);
  });

  it("separates the number, name, description and administrators chip of a row by spaces, so its heading reads as words", async () => {
    api.getResources.mockResolvedValue([
      { ...resource("room-2", "QA Room 2"), description: "Room two", administrators: [{ email: "bob@open-paas.org" }] },
    ]);
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    const heading = (await screen.findByRole("link", { name: "QA Room 2" })).closest("h4")!;
    expect(heading.textContent).toBe("1/ QA Room 2 Room two domains.calendarResources.administeredBy");
  });

  it("ties every field of the creation form to its caption", async () => {
    api.getResources.mockResolvedValue([]);
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));

    expect(screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "domains.calendarResources.fieldDescription" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "domains.calendarResources.creatorLabel *" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "domains.calendarResources.administratorsLabel" })).toBeTruthy();
  });
});

describe("CalendarDomainResources: phone layout", () => {
  it("wraps the actions under a readable name instead of breaking it in the middle of a word", async () => {
    api.getResources.mockResolvedValue([resource("room-2", "QA Room 2")]);
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    const heading = (await screen.findByRole("link", { name: "QA Room 2" })).closest("h4")!;
    expect(heading.parentElement!.className).toContain("flex-wrap");
    expect(heading.className).toContain("min-w-48");
    expect(heading.className).toContain("break-words");
    expect(heading.className).not.toContain("break-all");
  });
});

describe("CalendarDomainResources creation modal", () => {
  const fillAndCreate = async () => {
    userStatus.byUser = { "alice@open-paas.org": "exists" };
    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    const dialog = await screen.findByRole("dialog", { name: "domains.calendarResources.newTitle" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "domains.calendarResources.fieldName *" }), { target: { value: "Room" } });
    fireEvent.change(within(dialog).getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: "alice@open-paas.org" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common.create" }));
    return dialog;
  };

  it("opens the closed section and a modal from the +, then creates the resource and closes", async () => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockResolvedValue(undefined);
    render(<CalendarDomainResources domain="open-paas.org" />);

    await fillAndCreate();

    await vi.waitFor(() => expect(api.createResource).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Room", domain: "open-paas.org", creator: "alice@open-paas.org" }),
    ));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByPlaceholderText("domains.calendarResources.searchPlaceholder")).toBeTruthy();
  });

  it("keeps the modal open with the typed values and shows the refusal in it", async () => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockRejectedValue(new Error("Resource already exists"));
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    const dialog = await fillAndCreate();

    expect((await within(dialog).findByRole("alert")).textContent).toContain("Resource already exists");
    expect(within(dialog).getByRole("textbox", { name: "domains.calendarResources.fieldName *" })).toHaveProperty("value", "Room");
  });

  it("sends the name trimmed and the icon without its extension", async () => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockResolvedValue(undefined);
    userStatus.byUser = { "alice@open-paas.org": "exists" };
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    fireEvent.change(screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" }), { target: { value: "  Room  " } });
    fireEvent.change(screen.getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: "alice@open-paas.org" } });
    fireEvent.click(screen.getByRole("button", { name: "common.create" }));

    await vi.waitFor(() => expect(api.createResource).toHaveBeenCalledWith(expect.objectContaining({ name: "Room", icon: "home" })));
  });

  it.each(["", "   "])("keeps Create disabled for the blank name %j", async (blank) => {
    api.getResources.mockResolvedValue([]);
    userStatus.byUser = { "alice@open-paas.org": "exists" };
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    fireEvent.change(screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" }), { target: { value: blank } });
    fireEvent.change(screen.getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: "alice@open-paas.org" } });
    const create = screen.getByText("common.create").closest("button") as HTMLButtonElement;
    fireEvent.click(create);

    expect(create.disabled).toBe(true);
    expect(api.createResource).not.toHaveBeenCalled();
  });
});

describe("CalendarDomainResources creation: names the side service refuses", () => {
  const typeName = async (name: string) => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockResolvedValue(undefined);
    userStatus.byUser = { "alice@open-paas.org": "exists" };
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    const field = screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" });
    fireEvent.change(field, { target: { value: name } });
    fireEvent.change(screen.getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: "alice@open-paas.org" } });
    const create = screen.getByText("common.create").closest("button") as HTMLButtonElement;
    return { field, create };
  };

  it.each(["Room\t2", "Room\u00072"])("says why the name %j is refused and keeps Create disabled", async (name) => {
    const { field, create } = await typeName(name);
    fireEvent.click(create);

    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(field.getAttribute("aria-describedby")!)!.textContent).toBe("domains.calendarName.controlCharacters");
    expect(create.disabled).toBe(true);
    expect(api.createResource).not.toHaveBeenCalled();
  });

  it("says a name of spaces only is blank", async () => {
    const { field } = await typeName("   ");

    expect(document.getElementById(field.getAttribute("aria-describedby")!)!.textContent).toBe("domains.calendarName.blank");
  });

  it("creates a resource named with accents and an emoji", async () => {
    const { field, create } = await typeName("Salle de réunion 🚀");

    expect(field.getAttribute("aria-invalid")).toBe("false");
    fireEvent.click(create);
    await vi.waitFor(() => expect(api.createResource).toHaveBeenCalledWith(expect.objectContaining({ name: "Salle de réunion 🚀" })));
  });
});

describe("CalendarDomainResources creation: a typed administrator is never dropped", () => {
  const fill = async (admin: string) => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockResolvedValue(undefined);
    userStatus.byUser = { "alice@open-paas.org": "exists", "bob@open-paas.org": "exists", "nobody@open-paas.org": "not_found" };
    render(<CalendarDomainResources domain="open-paas.org" defaultOpen />);
    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    fireEvent.change(screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" }), { target: { value: "Room" } });
    fireEvent.change(screen.getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: "alice@open-paas.org" } });
    fireEvent.change(screen.getByLabelText("domains.calendarResources.administratorsLabel"), { target: { value: admin } });
  };
  const createButton = () => screen.getByText("common.create").closest("button") as HTMLButtonElement;

  it("creates the resource with the administrator typed but not added", async () => {
    await fill("bob@open-paas.org");
    fireEvent.click(createButton());

    await vi.waitFor(() => expect(api.createResource).toHaveBeenCalledWith(
      expect.objectContaining({ administrators: [{ email: "bob@open-paas.org" }] }),
    ));
  });

  it("keeps Create disabled and says why while the typed administrator is unknown", async () => {
    await fill("nobody@open-paas.org");

    expect(createButton().disabled).toBe(true);
    expect(screen.getByText("common.addOrClearPending")).toBeTruthy();
  });
});

describe("CalendarDomainResources creation: only users of the resource's domain", () => {
  const otherDomainHint = /domains\.calendarResources\.otherDomain/;
  const createButton = () => screen.getByText("common.create").closest("button") as HTMLButtonElement;
  const open = async (creator: string) => {
    api.getResources.mockResolvedValue([]);
    api.createResource.mockResolvedValue(undefined);
    userStatus.byUser = { "alice@open-paas.org": "exists", "bob@open-paas.org": "exists", "carol@qa-create.org": "exists", "carol@QA-Create.org": "exists" };
    render(<CalendarDomainResources domain="qa-create.org" defaultOpen />);
    fireEvent.click(await screen.findByTitle("domains.calendarResources.addTooltip"));
    fireEvent.change(screen.getByRole("textbox", { name: "domains.calendarResources.fieldName *" }), { target: { value: "QA Cross Room" } });
    fireEvent.change(screen.getByLabelText(/domains.calendarResources.creatorLabel/), { target: { value: creator } });
  };

  it("flags a creator of another domain in place of its existence and keeps Create disabled", async () => {
    await open("alice@open-paas.org");

    expect(screen.getByText(otherDomainHint)).toBeTruthy();
    expect(screen.queryByText("common.userExists")).toBeNull();
    fireEvent.click(createButton());
    expect(createButton().disabled).toBe(true);
    expect(api.createResource).not.toHaveBeenCalled();
  });

  it("accepts a creator of the domain whatever the case of its domain part", async () => {
    await open("carol@QA-Create.org");

    expect(screen.queryByText(otherDomainHint)).toBeNull();
    expect(screen.getByText("common.userExists")).toBeTruthy();
    fireEvent.click(createButton());
    await vi.waitFor(() => expect(api.createResource).toHaveBeenCalledWith(expect.objectContaining({ creator: "carol@QA-Create.org" })));
  });

  it("refuses to add an administrator of another domain, and blocks Create while it is typed", async () => {
    await open("carol@qa-create.org");
    const adminField = screen.getByLabelText("domains.calendarResources.administratorsLabel");
    fireEvent.change(adminField, { target: { value: "bob@open-paas.org" } });

    expect(screen.getByText(otherDomainHint)).toBeTruthy();
    expect((screen.getByRole("button", { name: "common.add" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(adminField, { key: "Enter" });
    expect(adminField).toHaveProperty("value", "bob@open-paas.org");
    expect(createButton().disabled).toBe(true);
    expect(screen.getByText("common.addOrClearPending")).toBeTruthy();
    fireEvent.click(createButton());
    expect(api.createResource).not.toHaveBeenCalled();
  });
});
