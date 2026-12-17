// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@/test/resize-observer";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options?.count !== undefined ? `${key} ${options.count}` : key),
  }),
}));
const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiClient")>()),
  apiClient: { get },
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/modules/users/api-client", () => ({ listUsernames: async () => ["alice@open-paas.org", "bob@open-paas.org"] }));

// Each section reports its count, open or not, as the real ones do once loaded
const section = vi.hoisted(() => (id: string, count: number) => async () => {
  const { useSectionFact, useSectionOpen } = await import("@/components/custom/collapsible-section");
  return {
    default: function Section() {
      const [open] = useSectionOpen(id);
      useSectionFact(id, count);
      return <p>{open ? `${id} open` : `${id} closed`}</p>;
    },
  };
});
vi.mock("./calendar-domain-admins", section("admins", 0));
vi.mock("./calendar-domain-resources", section("resources", 1));
vi.mock("./calendar-domain-team-calendars", section("team-calendars", 2));
vi.mock("./calendar-domain-team-address-books", section("team-address-books", 3));
vi.mock("./calendar-domain-settings", () => ({ default: () => null }));
vi.mock("./calendar-domain-tasks", () => ({ default: () => null }));
vi.mock("./domain-address-book-counts", () => ({ default: () => null }));

import CalendarDomainDetail from "./calendar-domain-detail";

const statusError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

const renderPage = (domain: string) => render(
  <MemoryRouter initialEntries={[`/domains/domain/${encodeURIComponent(domain)}`]}>
    <Routes><Route path="/domains/domain/:domain" element={<CalendarDomainDetail />} /></Routes>
  </MemoryRouter>
);

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("calendar domain page: summary", () => {
  it("heads the page with its users and what its sections counted, each chip opening its section", async () => {
    renderPage("open-paas.org");

    expect((await screen.findByRole("link", { name: "domains.summary.users 2" })).getAttribute("href")).toBe("/users?domain=open-paas.org");
    expect(screen.getByRole("button", { name: "domains.summary.admins 0" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "domains.summary.teamCalendars 2" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "domains.summary.teamAddressBooks 3" })).not.toBeNull();

    expect(screen.getByText("resources closed")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "domains.summary.resources 1" }));
    expect(screen.getByText("resources open")).not.toBeNull();
  });
});

describe("calendar domain page: domain state", () => {
  it("checks the domain with a GET, the side service answering 200 to any HEAD", async () => {
    renderPage("open-paas.org");
    expect(await screen.findByText("admins closed")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(get).toHaveBeenCalledWith("/domains/open-paas.org");
  });

  it("shows a notice and no section for a domain the server does not have", async () => {
    get.mockRejectedValue(statusError(404));
    renderPage("nope.org");
    expect((await screen.findByRole("alert")).textContent).toContain("domains.noDomain.missing");
    expect(screen.getByText("domains.noDomain.kind")).not.toBeNull();
    expect(screen.getByRole("link", { name: "domains.noDomain.back" }).getAttribute("href")).toBe("/domains");
    expect(screen.queryByText("domains.detailKind")).toBeNull();
    for (const name of ["admins closed", "resources closed", "team-calendars closed"]) {
      expect(screen.queryByText(name)).toBeNull();
    }
    expect(screen.queryByRole("link", { name: /domains.summary.users/ })).toBeNull();
  });

  it("renders the page as usual when the check fails for another reason", async () => {
    get.mockRejectedValue(statusError(403));
    renderPage("open-paas.org");
    expect(await screen.findByText("admins closed")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
