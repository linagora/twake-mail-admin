// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { ConfirmProvider } from "@/components/custom/confirm-provider";

const USERNAME = "emma@open-paas.org";

const api = vi.hoisted(() => ({
  getRegisteredUsers: vi.fn(),
  createRegisteredUser: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());
const head = vi.hoisted(() => vi.fn());

vi.mock("@/modules/registered-users/api-client", () => api);
vi.mock("@/lib/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiClient")>()),
  apiClient: { head },
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/modules/domain-admin/domain-context", () => ({ useDomain: () => "" }));
const bookingLinksMounted = vi.hoisted(() => vi.fn());
vi.mock("./calendar-user-tasks", () => ({
  default: ({ onDataDeleted }: { onDataDeleted?: () => void }) => <button onClick={onDataDeleted}>data deletion ended</button>,
}));
vi.mock("./user-calendars", () => ({ default: () => null }));
vi.mock("./user-booking-links", async () => {
  const { useEffect } = await import("react");
  return {
    default: function BookingLinks() {
      useEffect(() => bookingLinksMounted(), []);
      return null;
    },
  };
});
vi.mock("./user-address-books", () => ({ default: () => null }));

import CalendarUserDetail from "./calendar-user-detail";

const input = (label: string) => screen.getByLabelText(label, { exact: false }) as HTMLInputElement;

const openRegisterDialog = async () => {
  render(
    <MemoryRouter initialEntries={[`/users/${USERNAME}`]}>
      <ConfirmProvider>
        <Routes>
          <Route path="/users/:username" element={<CalendarUserDetail />} />
        </Routes>
      </ConfirmProvider>
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByText("users.registration.register"));
  await screen.findByText("users.registration.registerTitle");
};

const confirmDialog = () => fireEvent.click(screen.getByText("common.confirm"));

beforeEach(() => {
  api.getRegisteredUsers.mockResolvedValue([]);
  api.createRegisteredUser.mockResolvedValue(undefined);
  head.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Register user dialog", () => {
  it("does not register a user without lastname", async () => {
    await openRegisterDialog();
    confirmDialog();

    expect((await screen.findByRole("alert")).textContent).toBe("registeredUsers.lastnameRequired");
    expect(input("registeredUsers.firstname").value).toBe("emma");
    expect(api.createRegisteredUser).not.toHaveBeenCalled();
  });

  it("registers the user with the typed names", async () => {
    await openRegisterDialog();
    fireEvent.change(input("registeredUsers.lastname"), { target: { value: "Smith" } });
    confirmDialog();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.createRegisteredUser).toHaveBeenCalledWith({ id: USERNAME, email: USERNAME, firstname: "emma", lastname: "Smith" }, undefined);
  });

  it("stays open with the typed names when the server refuses the request", async () => {
    api.createRegisteredUser.mockRejectedValue(new Error("Invalid arguments supplied in the user request"));
    await openRegisterDialog();
    fireEvent.change(input("registeredUsers.firstname"), { target: { value: "Emma" } });
    fireEvent.change(input("registeredUsers.lastname"), { target: { value: "Smith" } });
    confirmDialog();

    expect((await screen.findByRole("alert")).textContent).toContain("Invalid arguments supplied in the user request");
    expect(input("registeredUsers.firstname").value).toBe("Emma");
    expect(input("registeredUsers.lastname").value).toBe("Smith");
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("calendar user page header", () => {
  const renderPage = () => render(
    <MemoryRouter initialEntries={[`/users/${USERNAME}`]}>
      <ConfirmProvider>
        <Routes>
          <Route path="/users/:username" element={<CalendarUserDetail />} />
        </Routes>
      </ConfirmProvider>
    </MemoryRouter>
  );

  it("heads the page with the user, their name and registration, under a breadcrumb to Users", async () => {
    api.getRegisteredUsers.mockResolvedValue([{ id: "1", email: USERNAME, firstname: "Emma", lastname: "Martin" }]);
    renderPage();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(USERNAME);
    expect(await screen.findByText("Emma Martin · users.registration.registeredLine")).not.toBeNull();
    expect(screen.getByRole("link", { name: "sidebar.users" }).getAttribute("href")).toBe("/users");
  });

  it("says when the user is not registered", async () => {
    renderPage();

    expect(await screen.findByText("users.registration.notRegisteredLine")).not.toBeNull();
    expect(screen.getByText("users.registration.notRegistered")).not.toBeNull();
  });
});

describe("calendar user page of an address without account", () => {
  const notFound = Object.assign(new Error("HTTP 404"), { response: { status: 404 } });

  const renderPage = (username = USERNAME) => render(
    <MemoryRouter initialEntries={[`/users/${encodeURIComponent(username)}`]}>
      <ConfirmProvider>
        <Routes>
          <Route path="/users/:username" element={<CalendarUserDetail />} />
        </Routes>
      </ConfirmProvider>
    </MemoryRouter>
  );

  it("says there is no account and offers no registration", async () => {
    head.mockRejectedValue(notFound);
    renderPage();

    expect((await screen.findByRole("alert")).textContent).toContain("users.noAccount.missing");
    expect(screen.getByText("users.noAccount.kind")).not.toBeNull();
    expect(head).toHaveBeenCalledWith(`/users/${encodeURIComponent(USERNAME)}`);
    expect(screen.queryByText("users.registration.notRegisteredHint")).toBeNull();
    expect(screen.queryByText("users.registration.register")).toBeNull();
    expect(api.createRegisteredUser).not.toHaveBeenCalled();
  });

  it("says an address no account can have is invalid, without asking the server", async () => {
    renderPage("not an address");

    expect((await screen.findByRole("alert")).textContent).toContain("users.noAccount.invalid");
    expect(screen.getByText("users.noAccount.invalidKind")).not.toBeNull();
    expect(screen.queryByText("users.registration.register")).toBeNull();
    expect(head).not.toHaveBeenCalled();
  });

  it("still offers registration when the account cannot be checked", async () => {
    head.mockRejectedValue(Object.assign(new Error("HTTP 403"), { response: { status: 403 } }));
    renderPage();

    expect(await screen.findByText("users.registration.register")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps showing a registered user whose account is gone", async () => {
    api.getRegisteredUsers.mockResolvedValue([{ id: "1", email: USERNAME, firstname: "Emma", lastname: "Martin" }]);
    head.mockRejectedValue(notFound);
    renderPage();

    expect(await screen.findByText("Emma Martin · users.registration.registeredLine")).not.toBeNull();
    expect(screen.queryByText("users.noAccount.kind")).toBeNull();
  });
});

describe("calendar user page after a data deletion", () => {
  const EMMA = { id: "1", email: USERNAME, firstname: "Emma", lastname: "Martin" };

  const renderPage = () => render(
    <MemoryRouter initialEntries={[`/users/${USERNAME}`]}>
      <ConfirmProvider>
        <Routes>
          <Route path="/users/:username" element={<CalendarUserDetail />} />
        </Routes>
      </ConfirmProvider>
    </MemoryRouter>
  );

  it("reads the booking links again once the deletion ended", async () => {
    api.getRegisteredUsers.mockResolvedValue([EMMA]);
    renderPage();
    await waitFor(() => expect(bookingLinksMounted).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByText("data deletion ended"));

    await waitFor(() => expect(bookingLinksMounted).toHaveBeenCalledTimes(2));
  });

  it("tells the user is no longer registered once the deletion removed them", async () => {
    api.getRegisteredUsers.mockResolvedValueOnce([EMMA]).mockResolvedValue([]);
    renderPage();
    await screen.findByText("Emma Martin · users.registration.registeredLine");

    fireEvent.click(screen.getByText("data deletion ended"));

    expect(await screen.findByText("users.registration.notRegistered")).not.toBeNull();
    expect(screen.queryByText("data deletion ended")).toBeNull();
  });
});
