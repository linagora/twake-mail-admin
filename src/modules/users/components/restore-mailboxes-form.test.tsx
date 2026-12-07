// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConfirmProvider } from "@/components/custom/confirm-provider";
import { useConfirm } from "@/hooks/use-confirm";
import RestoreMailboxesForm from "./restore-mailboxes-form";
import { RestoreMailboxesValues } from "../details/user-task-commands";

const USER = "bob@linagora.com";
const reported: RestoreMailboxesValues[] = [];

function Opener() {
  const confirm = useConfirm();
  const open = () => confirm({
    header: "Restore",
    message: <RestoreMailboxesForm username={USER} onChange={(values) => reported.push(values)} />,
  });
  return <button onClick={open}>open</button>;
}

const openDialog = async () => {
  render(<ConfirmProvider><Opener /></ConfirmProvider>);
  fireEvent.click(screen.getByText("open"));
  await screen.findByText("Restore");
};

const pick = (file: File) =>
  fireEvent.change(screen.getByLabelText("users.tasks.restoreBackup.archive"), { target: { files: [file] } });

const zipFile = () => new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])], "backup.zip", { type: "application/zip" });

const runButton = () => screen.getByRole("button", { name: /confirmTask.start|users.tasks.restoreBackup.forceConfirm/ }) as HTMLButtonElement;

const lastReported = () => reported[reported.length - 1];

afterEach(() => {
  cleanup();
  reported.length = 0;
});

describe("restore mailboxes form", () => {
  it("keeps Run disabled until a backup is picked", async () => {
    await openDialog();
    expect(runButton().disabled).toBe(true);
    expect(screen.getByText("users.tasks.restoreBackup.archiveHint")).not.toBeNull();
  });

  it("refuses a file that is not a ZIP archive, on the field, with Run disabled", async () => {
    await openDialog();
    pick(new File(["not a zip"], "backup.zip", { type: "application/zip" }));

    await screen.findByText("users.tasks.restoreBackup.notZip");
    expect(screen.getByLabelText("users.tasks.restoreBackup.archive").getAttribute("aria-invalid")).toBe("true");
    expect(runButton().disabled).toBe(true);
    expect(lastReported().archive).toBeNull();
  });

  it("refuses an empty file", async () => {
    await openDialog();
    pick(new File([], "backup.zip"));

    await screen.findByText("users.tasks.restoreBackup.emptyArchive");
    expect(runButton().disabled).toBe(true);
  });

  it("enables Run once a ZIP backup is picked, and reports it", async () => {
    await openDialog();
    const file = zipFile();
    pick(file);

    await waitFor(() => expect(runButton().disabled).toBe(false));
    expect(lastReported()).toEqual({ archive: file, force: false });
  });

  it("says that a forced restore keeps the existing data when the archive cannot be read", async () => {
    await openDialog();
    expect(screen.getByText("users.tasks.restoreBackup.forceHelp")).not.toBeNull();
    expect(screen.getByLabelText("users.tasks.restoreBackup.force").getAttribute("aria-describedby"))
      .toBe(screen.getByText("users.tasks.restoreBackup.forceHelp").id);
  });

  it("turns destructive once forced: consequence, and the user name to type", async () => {
    await openDialog();
    pick(zipFile());
    await waitFor(() => expect(runButton().disabled).toBe(false));

    fireEvent.click(screen.getByLabelText("users.tasks.restoreBackup.force"));

    expect(await screen.findByText("users.tasks.restoreBackup.forceConsequence")).not.toBeNull();
    expect(runButton().textContent).toBe("users.tasks.restoreBackup.forceConfirm");
    expect(runButton().disabled).toBe(true);
    expect(lastReported().force).toBe(true);

    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "BOB@linagora.com" } });
    expect(runButton().disabled).toBe(false);
  });

  it("asks the user name again when forced anew", async () => {
    await openDialog();
    pick(zipFile());
    await waitFor(() => expect(runButton().disabled).toBe(false));
    const force = screen.getByLabelText("users.tasks.restoreBackup.force");

    fireEvent.click(force);
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: USER } });
    fireEvent.click(force);
    expect(screen.queryByLabelText("confirm.typeToConfirm")).toBeNull();
    expect(screen.queryByText("users.tasks.restoreBackup.forceConsequence")).toBeNull();
    expect(runButton().textContent).toBe("confirmTask.start");
    expect(runButton().disabled).toBe(false);

    fireEvent.click(force);
    expect((screen.getByLabelText("confirm.typeToConfirm") as HTMLInputElement).value).toBe("");
    expect(runButton().disabled).toBe(true);
  });
});
