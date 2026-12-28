// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";

const ui = vi.hoisted(() => ({
  toast: vi.fn(),
  taskCreatedToast: vi.fn(),
  getTaskDetail: vi.fn(),
  allowed: true,
  domain: "",
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => ui.allowed }));
vi.mock("@/modules/domain-admin/domain-context", () => ({ useDomain: () => ui.domain }));
vi.mock("@/modules/common-tasks/api-client", () => ({ getTaskDetail: ui.getTaskDetail }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: ui.toast }) }));
vi.mock("@/hooks/use-task-created-toast", () => ({ useTaskCreatedToast: () => ui.taskCreatedToast }));

import { AxiosError, AxiosHeaders } from "axios";
import { ImportCollectionButton } from "./dav-collection-actions";

const importCollection = vi.fn();

const refusal = (status: number, message: string) =>
  new AxiosError("Refused", "ERR_BAD_REQUEST", undefined, undefined, {
    status, statusText: "", headers: {}, config: { headers: new AxiosHeaders() },
    data: { statusCode: status, type: "InvalidArgument", message },
  });

const IMPORTS = [
  { kind: "calendar", taskType: "calendar-import", content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n" },
  { kind: "address book", taskType: "addressbook-import", content: "BEGIN:VCARD\r\nEND:VCARD\r\n" },
];

function renderButton(taskType: string) {
  render(
    <ImportCollectionButton
      owner="bob@linagora.com"
      collectionId="c1"
      accept=".ics"
      importCollection={importCollection}
      title="importTitle"
      taskType={taskType}
      errorTitle="errorImport"
      onImported={vi.fn()}
    />
  );
}

const pick = (content: string) => {
  const input = document.querySelector("input[type=file]") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([content], "file")] } });
};

// The toast description, rendered as the Toaster would
async function refusedToast(): Promise<HTMLElement> {
  await waitFor(() => expect(ui.toast).toHaveBeenCalled());
  const { title, description } = ui.toast.mock.calls[0][0] as { title: string; description: ReactNode };
  expect(title).toBe("errorImport");
  cleanup();
  return render(<MemoryRouter>{description}</MemoryRouter>).container;
}

beforeEach(() => {
  importCollection.mockReset();
  ui.toast.mockReset();
  ui.taskCreatedToast.mockReset();
  ui.allowed = true;
  ui.domain = "";
});

afterEach(cleanup);

describe.each(IMPORTS)("ImportCollectionButton refusals of a $kind import", ({ taskType, content }) => {
  it.each([
    [413, "Request body must not exceed 1048576 bytes", "common.importRefused.tooLarge"],
    [400, "Invalid request body: 12 items to import, beyond the maximum of 10", "common.importRefused.tooManyItems"],
    [408, "Request timeout", "common.importRefused.timeout"],
    [429, "Too many pending imports", "common.importRefused.tooManyPending"],
  ])("explains a %i, with the server message, and announces no task", async (status, message, hint) => {
    importCollection.mockRejectedValue(refusal(status, message));
    renderButton(taskType);

    pick(content);

    await refusedToast();
    expect(screen.getByText(hint)).not.toBeNull();
    expect(screen.getByText(message)).not.toBeNull();
    expect(ui.taskCreatedToast).not.toHaveBeenCalled();
  });

  it("keeps the generic handling for an invalid document", async () => {
    importCollection.mockRejectedValue(refusal(400, "Invalid ICS document"));
    renderButton(taskType);

    pick(content);

    await refusedToast();
    expect(screen.getByText("Invalid ICS document")).not.toBeNull();
    expect(screen.queryByText(/common\.importRefused/)).toBeNull();
  });

  it("links a 429 to the Tasks list of its import type", async () => {
    importCollection.mockRejectedValue(refusal(429, "Too many pending imports"));
    renderButton(taskType);

    pick(content);

    await refusedToast();
    const link = screen.getByText("common.importRefused.pendingTasksLink").closest("a");
    expect(link?.getAttribute("href")).toBe(`/tasks?type=${taskType}`);
  });
});

describe("ImportCollectionButton link to the pending imports", () => {
  it("is not offered when the profile cannot list the tasks", async () => {
    ui.allowed = false;
    importCollection.mockRejectedValue(refusal(429, "Too many pending imports"));
    renderButton("calendar-import");

    pick("BEGIN:VCALENDAR");

    await refusedToast();
    expect(screen.getByText("common.importRefused.tooManyPending")).not.toBeNull();
    expect(screen.queryByText("common.importRefused.pendingTasksLink")).toBeNull();
  });

  it("is not offered to a domain administrator, whose Tasks page does not list by type", async () => {
    ui.domain = "linagora.com";
    importCollection.mockRejectedValue(refusal(429, "Too many pending imports"));
    renderButton("addressbook-import");

    pick("BEGIN:VCARD");

    await refusedToast();
    expect(screen.queryByText("common.importRefused.pendingTasksLink")).toBeNull();
  });
});
