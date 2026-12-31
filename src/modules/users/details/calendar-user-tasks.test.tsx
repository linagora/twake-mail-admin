// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConfirmProvider } from "@/components/custom/confirm-provider";

const api = vi.hoisted(() => ({
  deleteUserData: vi.fn(),
  archiveUserCalendarEvents: vi.fn(),
  republishUserContacts: vi.fn(),
  reindexUserContactAutocomplete: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());

vi.mock("../api-client", () => api);
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
// Every route is allowed, so the created task would be followed through a real HTTP await call
const followTask = vi.hoisted(() => vi.fn(async (): Promise<unknown> => undefined));
vi.mock("@/hooks/task-outcome", () => ({ followTask }));

import CalendarUserTasks from "./calendar-user-tasks";

const USERNAME = "alice@open-paas.org";

const renderTasks = (onDataDeleted?: () => void) => {
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <CalendarUserTasks username={USERNAME} onDataDeleted={onDataDeleted} />
      </ConfirmProvider>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByText("users.calendarTasks.title"));
};

const runTask = (label: string) => {
  const row = screen.getByText(label).closest("[data-task-row]") as HTMLElement;
  fireEvent.click(row.querySelector("button")!);
};

const paramInput = (key: string) => screen.getByLabelText(`${key} (common.optional)`) as HTMLInputElement;

const typeInto = (key: string, value: string) => fireEvent.change(paramInput(key), { target: { value } });

const clickConfirm = () => fireEvent.click(screen.getByRole("button", { name: /^(confirmTask.start|commonTasks.archiveAllEvents)$/ }));

beforeEach(() => {
  api.archiveUserCalendarEvents.mockResolvedValue({ taskId: "task-1" });
  api.republishUserContacts.mockResolvedValue({ taskId: "task-2" });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("calendar user tasks: dialogs stay open until the request is accepted", () => {
  it("keeps the archive dialog open with the typed values when WebAdmin rejects them", async () => {
    api.archiveUserCalendarEvents.mockRejectedValueOnce(new Error("Illegal value supplied for query parameter 'eventsPerSecond'"));
    renderTasks();
    runTask("users.calendarTasks.archiveButton");
    // Valid for the console, refused by the server
    typeInto("eventsPerSecond", "99999");

    clickConfirm();

    expect((await screen.findByRole("alert")).textContent).toContain("Illegal value supplied for query parameter 'eventsPerSecond'");
    expect(screen.getByText("users.calendarTasks.archiveTitle")).not.toBeNull();
    expect(paramInput("eventsPerSecond").value).toBe("99999");
    expect(toast).not.toHaveBeenCalled();
  });

  it("sends the corrected values and closes the archive dialog once accepted", async () => {
    api.archiveUserCalendarEvents.mockRejectedValueOnce(new Error("Illegal value"));
    renderTasks();
    runTask("users.calendarTasks.archiveButton");
    typeInto("eventsPerSecond", "99999");
    clickConfirm();
    await screen.findByRole("alert");

    typeInto("eventsPerSecond", "50");
    clickConfirm();

    await waitFor(() => expect(screen.queryByText("users.calendarTasks.archiveTitle")).toBeNull());
    expect(api.archiveUserCalendarEvents).toHaveBeenLastCalledWith(USERNAME, expect.objectContaining({ eventsPerSecond: "50" }));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "common.taskCreated" }));
  });

  it("keeps the republish contacts dialog open with the typed values when the request fails", async () => {
    api.republishUserContacts.mockRejectedValueOnce(new Error("POST /users/alice%40open-paas.org/contacts can not be found"));
    renderTasks();
    runTask("users.calendarTasks.republishContactsButton");
    typeInto("contactsPerSecond", "7");

    clickConfirm();

    expect((await screen.findByRole("alert")).textContent).toContain("can not be found");
    expect(paramInput("contactsPerSecond").value).toBe("7");
    expect(api.republishUserContacts).toHaveBeenCalledWith(USERNAME, { contactsPerSecond: "7" });
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("calendar user tasks: resuming a data deletion", () => {
  const STEP = "DavDomainMemberDeletionTaskStep";
  const fromStepField = () => screen.getByLabelText("deleteUserDataForm.fromStep");

  const openDeleteDialog = async () => {
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");
  };

  it("previews the command without a step until one is typed", async () => {
    await openDeleteDialog();

    expect(screen.getByRole("dialog").textContent).toContain(`curl -XPOST /users/${USERNAME}?action=deleteData`);
    expect(screen.getByRole("dialog").textContent).not.toContain("&fromStep=");
  });

  it("shows the domain member step in the preview and sends it unchanged", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-3" });
    await openDeleteDialog();

    fireEvent.change(fromStepField(), { target: { value: STEP } });

    expect(await screen.findByText(new RegExp(`action=deleteData&fromStep=${STEP}`))).not.toBeNull();

    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, STEP));
  });

  it("trims the typed step before sending it", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-4" });
    await openDeleteDialog();

    fireEvent.change(fromStepField(), { target: { value: `  ${STEP} ` } });
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, STEP));
  });

  it("starts from the beginning when only spaces are typed", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-5" });
    await openDeleteDialog();

    fireEvent.change(fromStepField(), { target: { value: "  " } });
    expect(screen.getByRole("dialog").textContent).not.toContain("&fromStep=");
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, undefined));
  });
});

describe("calendar user tasks: the steps of a data deletion", () => {
  const offeredSteps = () => {
    const list = document.getElementById(screen.getByLabelText("deleteUserDataForm.fromStep").getAttribute("list")!)!;
    return [...list.querySelectorAll("option")].map((o) => [o.value, o.label]);
  };

  it("offers the side service steps in their order, the contact autocomplete before the contacts, the sync change logs after the DAV steps and the settings, secret links and unsent mails before the user record", async () => {
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");

    expect(offeredSteps()).toEqual([
      ["DavCalendarDeletionTaskStep", "deleteUserDataForm.calendarSteps.calendars"],
      ["ContactAutocompleteDeletionTaskStep", "deleteUserDataForm.calendarSteps.contactAutocomplete"],
      ["DavContactDeletionTaskStep", "deleteUserDataForm.calendarSteps.contacts"],
      ["DavDomainMemberDeletionTaskStep", "deleteUserDataForm.calendarSteps.domainMembers"],
      ["DavSyncChangeLogDeletionTaskStep", "deleteUserDataForm.calendarSteps.syncChangeLogs"],
      ["CalendarSearchDeletionTaskStep", "deleteUserDataForm.calendarSteps.search"],
      ["BookingLinkDeletionTaskStep", "deleteUserDataForm.calendarSteps.bookingLinks"],
      ["UserConfigurationDeletionTaskStep", "deleteUserDataForm.calendarSteps.userSettings"],
      ["SecretLinkDeletionTaskStep", "deleteUserDataForm.calendarSteps.secretLinks"],
      ["UnsentMailDeletionTaskStep", "deleteUserDataForm.calendarSteps.unsentMails"],
      ["OpenPaaSUserDeletionTaskStep", "deleteUserDataForm.calendarSteps.user"],
    ]);
  });

  it("resumes from the booking links step", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-4" });
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");

    fireEvent.change(screen.getByLabelText("deleteUserDataForm.fromStep"), { target: { value: "BookingLinkDeletionTaskStep" } });
    expect(await screen.findByText(/action=deleteData&fromStep=BookingLinkDeletionTaskStep/)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, "BookingLinkDeletionTaskStep"));
  });

  it("resumes from the unsent mails step, the request matching the preview", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-4b" });
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");

    fireEvent.change(screen.getByLabelText("deleteUserDataForm.fromStep"), { target: { value: "  UnsentMailDeletionTaskStep " } });
    expect(await screen.findByText(/action=deleteData&fromStep=UnsentMailDeletionTaskStep/)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, "UnsentMailDeletionTaskStep"));
  });

  it("resumes from the sync change logs step, the request matching the preview", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-4c" });
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");

    fireEvent.change(screen.getByLabelText("deleteUserDataForm.fromStep"), { target: { value: "DavSyncChangeLogDeletionTaskStep" } });
    expect(await screen.findByText(/action=deleteData&fromStep=DavSyncChangeLogDeletionTaskStep/)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, "DavSyncChangeLogDeletionTaskStep"));
  });

  it("resumes from the contact autocomplete step, the request matching the preview", async () => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-4d" });
    renderTasks();
    runTask("users.tasks.deleteData");
    await screen.findByLabelText("confirm.typeToConfirm");

    fireEvent.change(screen.getByLabelText("deleteUserDataForm.fromStep"), { target: { value: "ContactAutocompleteDeletionTaskStep" } });
    expect(await screen.findByText(/action=deleteData&fromStep=ContactAutocompleteDeletionTaskStep/)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));

    await waitFor(() => expect(api.deleteUserData).toHaveBeenCalledWith(USERNAME, "ContactAutocompleteDeletionTaskStep"));
  });
});

describe("calendar user tasks: the page after a data deletion", () => {
  const deleteData = async (onDataDeleted: () => void) => {
    api.deleteUserData.mockResolvedValueOnce({ taskId: "task-5" });
    renderTasks(onDataDeleted);
    runTask("users.tasks.deleteData");
    fireEvent.change(await screen.findByLabelText("confirm.typeToConfirm"), { target: { value: USERNAME } });
    fireEvent.click(screen.getByRole("button", { name: "confirm.deleteUserData" }));
    await waitFor(() => expect(followTask).toHaveBeenCalled());
  };

  it("is told once the deletion ended, to re-read what it removed", async () => {
    followTask.mockResolvedValueOnce({ taskId: "task-5", status: "completed" });
    const onDataDeleted = vi.fn();

    await deleteData(onDataDeleted);

    await waitFor(() => expect(onDataDeleted).toHaveBeenCalledTimes(1));
  });

  it("is not told while the end of the deletion is unknown", async () => {
    const onDataDeleted = vi.fn();

    await deleteData(onDataDeleted);

    expect(onDataDeleted).not.toHaveBeenCalled();
  });
});

describe("calendar user tasks: archival without criteria", () => {
  const archiveButton = () => screen.getByRole("button", { name: /^(confirmTask.start|commonTasks.archiveAllEvents)$/ });

  it("warns that every event of the user moves, on a red Archive all events", async () => {
    renderTasks();
    runTask("users.calendarTasks.archiveButton");

    expect((await screen.findByRole("status")).textContent).toBe("users.calendarTasks.archiveAllWarning");
    await waitFor(() => expect(archiveButton().textContent).toBe("commonTasks.archiveAllEvents"));
    expect(archiveButton().className).toContain("bg-destructive");
  });

  it("drops the warning once a criterion is set", async () => {
    renderTasks();
    runTask("users.calendarTasks.archiveButton");
    await screen.findByRole("status");

    typeInto("createdBefore", "30");

    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(archiveButton().textContent).toBe("confirmTask.start");
    expect(archiveButton().className).not.toContain("bg-destructive");
    expect(screen.getByText(/createdBefore=30d/)).not.toBeNull();
  });
});

describe("calendar user tasks: a rate the server would refuse", () => {
  it("is flagged on its field and never sent", async () => {
    renderTasks();
    runTask("users.calendarTasks.archiveButton");
    typeInto("eventsPerSecond", "abc");

    expect((await screen.findByRole("alert")).textContent).toBe("commonTasks.params.invalidPositiveInteger");
    clickConfirm();
    expect(api.archiveUserCalendarEvents).not.toHaveBeenCalled();
  });
});

describe("calendar user tasks: reindex the contact autocomplete of the user", () => {
  const AUTOCOMPLETE = "users.calendarTasks.reindexAutocompleteButton";

  it("describes it and previews the command of the user", () => {
    renderTasks();
    expect(screen.getByText("users.tasks.desc.reindexAutocomplete")).not.toBeNull();

    runTask(AUTOCOMPLETE);

    expect(within(screen.getByRole("dialog")).getByText(`curl -XPOST /users/${USERNAME}/contacts/autocomplete?task=reindex`)).not.toBeNull();
  });

  it("starts the reindexing of the user and announces it", async () => {
    api.reindexUserContactAutocomplete.mockResolvedValueOnce({ taskId: "task-3" });
    renderTasks();
    runTask(AUTOCOMPLETE);

    clickConfirm();

    await waitFor(() => expect(screen.queryByText("users.calendarTasks.reindexAutocompleteTitle")).toBeNull());
    expect(api.reindexUserContactAutocomplete).toHaveBeenCalledWith(USERNAME);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "common.taskCreated" }));
  });

  it("keeps the dialog open with the server message when the user is unknown", async () => {
    api.reindexUserContactAutocomplete.mockRejectedValueOnce(new Error(`user not found: ${USERNAME}`));
    renderTasks();
    runTask(AUTOCOMPLETE);

    clickConfirm();

    expect((await screen.findByRole("alert")).textContent).toContain(`user not found: ${USERNAME}`);
    expect(screen.getByText("users.calendarTasks.reindexAutocompleteTitle")).not.toBeNull();
    expect(toast).not.toHaveBeenCalled();
  });
});
