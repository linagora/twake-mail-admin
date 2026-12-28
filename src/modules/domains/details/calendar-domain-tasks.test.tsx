// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, within, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConfirmProvider } from "@/components/custom/confirm-provider";

const api = vi.hoisted(() => ({
  deleteAllUsersData: vi.fn(),
  syncDomainMembers: vi.fn(),
  republishDomainContacts: vi.fn(),
  reindexDomainContactAutocomplete: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());

vi.mock("../api-client", () => api);
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
// Every route is allowed, so the created task would be followed through a real HTTP await call
vi.mock("@/hooks/task-outcome", () => ({ followTask: vi.fn(async () => undefined) }));

import CalendarDomainTasks from "./calendar-domain-tasks";

const DOMAIN = "open-paas.org";

const openRepublishDialog = () => {
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <CalendarDomainTasks domain={DOMAIN} defaultOpen />
      </ConfirmProvider>
    </MemoryRouter>
  );
  const row = screen.getByText("domains.calendarTasks.republishContactsButton").closest("[data-task-row]") as HTMLElement;
  fireEvent.click(within(row).getByRole("button", { name: /^common\.run / }));
};

const contactsPerSecondInput = () => screen.getByLabelText("contactsPerSecond (common.optional)") as HTMLInputElement;
const clickConfirm = () => fireEvent.click(screen.getByRole("button", { name: /^(confirmTask.start|commonTasks.archiveAllEvents)$/ }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("calendar domain tasks: republish contacts dialog", () => {
  it("stays open with the typed values when the request fails", async () => {
    api.republishDomainContacts.mockRejectedValueOnce(new Error("POST /domains/open-paas.org/contacts can not be found"));
    openRepublishDialog();
    fireEvent.change(contactsPerSecondInput(), { target: { value: "7" } });

    clickConfirm();

    expect((await screen.findByRole("alert")).textContent).toContain("can not be found");
    expect(screen.getByText("domains.calendarTasks.republishContactsTitle")).not.toBeNull();
    expect(contactsPerSecondInput().value).toBe("7");
    expect(toast).not.toHaveBeenCalled();
  });

  it("closes once the request is accepted", async () => {
    api.republishDomainContacts.mockResolvedValueOnce({ taskId: "task-1" });
    openRepublishDialog();
    fireEvent.change(contactsPerSecondInput(), { target: { value: "7" } });

    clickConfirm();

    await waitFor(() => expect(screen.queryByText("domains.calendarTasks.republishContactsTitle")).toBeNull());
    expect(api.republishDomainContacts).toHaveBeenCalledWith(DOMAIN, expect.objectContaining({ contactsPerSecond: "7" }));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "common.taskCreated" }));
  });
});

describe("calendar domain tasks: sync domain members dialog", () => {
  it("stays open and shows the refusal in the dialog, not in a toast", async () => {
    api.syncDomainMembers.mockRejectedValueOnce(new Error("POST /addressbook/domain-members/open-paas.org can not be found"));
    render(
      <MemoryRouter>
        <ConfirmProvider>
          <CalendarDomainTasks domain={DOMAIN} defaultOpen />
        </ConfirmProvider>
      </MemoryRouter>
    );
    const row = screen.getByText("domains.calendarTasks.syncButton").closest("[data-task-row]") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: /^common\.run / }));
    fireEvent.click(screen.getByRole("button", { name: "common.confirm" }));

    expect((await screen.findByRole("alert")).textContent).toContain("can not be found");
    expect(screen.getByText("domains.calendarTasks.syncTitle")).not.toBeNull();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("calendar domain tasks: reindex the contact autocomplete of the domain", () => {
  const openReindexDialog = () => {
    render(
      <MemoryRouter>
        <ConfirmProvider>
          <CalendarDomainTasks domain={DOMAIN} defaultOpen />
        </ConfirmProvider>
      </MemoryRouter>
    );
    const row = screen.getByText("domains.calendarTasks.reindexAutocompleteButton").closest("[data-task-row]") as HTMLElement;
    expect(within(row).queryByText("domains.calendarTasks.reindexAutocompleteDesc")).not.toBeNull();
    fireEvent.click(within(row).getByRole("button", { name: /^common\.run / }));
  };

  it("previews the command of the domain", () => {
    openReindexDialog();

    expect(within(screen.getByRole("dialog")).getByText(`curl -XPOST /domains/${DOMAIN}/contacts/autocomplete?task=reindex`)).not.toBeNull();
  });

  it("starts the reindexing of the domain and announces it", async () => {
    api.reindexDomainContactAutocomplete.mockResolvedValueOnce({ taskId: "task-1" });
    openReindexDialog();

    clickConfirm();

    await waitFor(() => expect(screen.queryByText("domains.calendarTasks.reindexAutocompleteTitle")).toBeNull());
    expect(api.reindexDomainContactAutocomplete).toHaveBeenCalledWith(DOMAIN);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "common.taskCreated" }));
  });

  it("keeps the dialog open with the server message when the domain is unknown", async () => {
    api.reindexDomainContactAutocomplete.mockRejectedValueOnce(new Error("domain not found: open-paas.org"));
    openReindexDialog();

    clickConfirm();

    expect((await screen.findByRole("alert")).textContent).toContain("domain not found: open-paas.org");
    expect(screen.getByText("domains.calendarTasks.reindexAutocompleteTitle")).not.toBeNull();
    expect(toast).not.toHaveBeenCalled();
  });
});
