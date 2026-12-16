// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProxyResolver, type HttpVerb, type ProxyRule } from "@/lib/proxy-resolver";

const proxy = vi.hoisted(() => ({ resolver: null as { isAllowed: (verb: never, pattern: string) => boolean } | null }));
const api = vi.hoisted(() => ({
  getDomainAddressBookContactCount: vi.fn(),
  exportDomainAddressBook: vi.fn(),
  importDomainAddressBook: vi.fn(),
  clearDomainAddressBook: vi.fn(),
  copyIntoDomainAddressBook: vi.fn(),
}));

vi.mock("@/lib/proxy-resolver-context", () => ({
  useIsAllowed: (verb: HttpVerb, pattern: string) => proxy.resolver!.isAllowed(verb as never, pattern),
}));
vi.mock("../api-client", () => api);
const ui = vi.hoisted(() => ({ toast: vi.fn(), taskCreatedToast: vi.fn(), getTaskDetail: vi.fn() }));
vi.mock("@/modules/common-tasks/api-client", () => ({ getTaskDetail: ui.getTaskDetail }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: ui.toast }) }));
vi.mock("@/hooks/use-task-created-toast", () => ({ useTaskCreatedToast: () => ui.taskCreatedToast }));

import { AxiosError, AxiosHeaders } from "axios";
import DomainAddressBookCounts from "./domain-address-book-counts";

const ALL = [{ endpoint: "/domains/{domain}/addressbooks/*" }];

function renderWith(rules: ProxyRule[]) {
  proxy.resolver = new ProxyResolver(rules);
  render(<DomainAddressBookCounts domain="linagora.com" />);
}

const unfold = () => fireEvent.click(screen.getByText("domains.addressBookCounts.title"));

beforeEach(() => {
  api.getDomainAddressBookContactCount.mockReset();
  api.exportDomainAddressBook.mockReset();
  api.importDomainAddressBook.mockReset();
  api.clearDomainAddressBook.mockReset();
  api.copyIntoDomainAddressBook.mockReset();
  ui.toast.mockReset();
  ui.taskCreatedToast.mockReset();
  ui.getTaskDetail.mockReset();
});

afterEach(cleanup);

describe("domain address book contact counts", () => {
  it("is folded and reads nothing until unfolded", () => {
    renderWith(ALL);

    expect(screen.queryByText("domains.addressBookCounts.dab")).toBeNull();
    expect(api.getDomainAddressBookContactCount).not.toHaveBeenCalled();
  });

  it("shows both counts, fetched for the domain, once unfolded", async () => {
    api.getDomainAddressBookContactCount.mockImplementation(async (_domain: string, id: string) =>
      ({ count: id === "dab" ? 12 : 805 })
    );
    renderWith(ALL);
    unfold();

    expect(await screen.findByText("12")).not.toBeNull();
    expect(await screen.findByText("805")).not.toBeNull();
    expect(api.getDomainAddressBookContactCount).toHaveBeenCalledWith("linagora.com", "dab");
    expect(api.getDomainAddressBookContactCount).toHaveBeenCalledWith("linagora.com", "domain-members");
  });

  it("only shows the counters the profile allows", async () => {
    api.getDomainAddressBookContactCount.mockResolvedValue({ count: 3 });
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/domain-members/contactCount" }]);
    unfold();

    expect(await screen.findByText("3")).not.toBeNull();
    expect(screen.queryByText("domains.addressBookCounts.dab")).toBeNull();
    expect(api.getDomainAddressBookContactCount).toHaveBeenCalledWith("linagora.com", "domain-members");
    expect(api.getDomainAddressBookContactCount).not.toHaveBeenCalledWith("linagora.com", "dab");
  });

  it("hides the whole section without any allowed counter", () => {
    renderWith([{ endpoint: "/domains/{domain}/settings" }]);
    expect(screen.queryByText("domains.addressBookCounts.title")).toBeNull();
    expect(api.getDomainAddressBookContactCount).not.toHaveBeenCalled();
  });

  it("offers export for both address books but import for the domain address book only", () => {
    api.getDomainAddressBookContactCount.mockResolvedValue({ count: 3 });
    renderWith(ALL);
    unfold();

    expect(screen.getAllByTitle("domains.addressBookCounts.exportTitle")).toHaveLength(2);
    expect(screen.getAllByTitle("domains.addressBookCounts.importTitle")).toHaveLength(1);
  });

  it("shows an address book the profile can only export", () => {
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/domain-members?action=export" }]);
    unfold();

    expect(screen.getByText("domains.addressBookCounts.domainMembers")).not.toBeNull();
    expect(screen.queryByText("domains.addressBookCounts.dab")).toBeNull();
    expect(screen.queryByTitle("domains.addressBookCounts.importTitle")).toBeNull();
    expect(api.getDomainAddressBookContactCount).not.toHaveBeenCalled();
  });

  it("exports the address book of the domain", async () => {
    api.exportDomainAddressBook.mockResolvedValue(new Blob([""]));
    window.URL.createObjectURL = vi.fn(() => "blob:vcf");
    window.URL.revokeObjectURL = vi.fn();
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=export" }]);
    unfold();

    fireEvent.click(screen.getByTitle("domains.addressBookCounts.exportTitle"));

    await waitFor(() => expect(window.URL.revokeObjectURL).toHaveBeenCalled());
    expect(api.exportDomainAddressBook).toHaveBeenCalledWith("linagora.com", "dab");
  });

  it("says what each address book holds, the shared one with its technical id", () => {
    api.getDomainAddressBookContactCount.mockResolvedValue({ count: 3 });
    renderWith(ALL);
    unfold();

    expect(screen.getByText("dab").className).toContain("font-mono");
    expect(screen.getByText("domains.addressBookCounts.hints.dab")).not.toBeNull();
    expect(screen.getByText("domains.addressBookCounts.hints.domainMembers")).not.toBeNull();
  });

  it("offers to clear the domain address book only", () => {
    api.getDomainAddressBookContactCount.mockResolvedValue({ count: 3 });
    renderWith(ALL);
    unfold();

    expect(screen.getAllByTitle("domains.addressBookCounts.clear.title")).toHaveLength(1);
  });

  it("clears only once the domain name is typed", async () => {
    api.clearDomainAddressBook.mockResolvedValue({ taskId: "6d3bb34e" });
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab/contacts" }]);
    unfold();
    fireEvent.click(screen.getByTitle("domains.addressBookCounts.clear.title"));
    const submit = screen.getByRole("button", { name: "domains.addressBookCounts.clear.submit" }) as HTMLButtonElement;

    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.clear.sourceDomain"), { target: { value: " student.school.org " } });
    // The technical id no longer confirms it: the name of the domain emptied does
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "dab" } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "linagora.com" } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    await waitFor(() => expect(api.clearDomainAddressBook).toHaveBeenCalledWith("linagora.com", "dab", "student.school.org"));
  });

  it("refuses an invalid source domain", () => {
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab/contacts" }]);
    unfold();
    fireEvent.click(screen.getByTitle("domains.addressBookCounts.clear.title"));
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.clear.sourceDomain"), { target: { value: "not a domain" } });
    fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "linagora.com" } });

    expect(screen.getByText("domains.addressBookCounts.clear.invalidSourceDomain")).not.toBeNull();
    expect((screen.getByRole("button", { name: "domains.addressBookCounts.clear.submit" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("offers to copy users into the domain address book only", () => {
    api.getDomainAddressBookContactCount.mockResolvedValue({ count: 3 });
    renderWith(ALL);
    unfold();

    expect(screen.getAllByTitle("domains.addressBookCounts.copy.title")).toHaveLength(1);
  });

  it("hides the copy action the profile does not allow", () => {
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=import" }]);
    unfold();

    expect(screen.queryByTitle("domains.addressBookCounts.copy.title")).toBeNull();
  });

  it("copies the users of the source domain with an LDAP filter", async () => {
    api.copyIntoDomainAddressBook.mockResolvedValue({ taskId: "6d3bb34e" });
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=copyFrom" }]);
    unfold();
    fireEvent.click(screen.getByTitle("domains.addressBookCounts.copy.title"));
    const submit = screen.getByRole("button", { name: "domains.addressBookCounts.copy.submit" }) as HTMLButtonElement;

    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.copy.sourceDomain"), { target: { value: " students.school.org " } });
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.copy.ldapFilter"), { target: { value: " (employeeType=student) " } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    await waitFor(() => expect(api.copyIntoDomainAddressBook).toHaveBeenCalledWith(
      "linagora.com", "dab", "students.school.org", "(employeeType=student)"
    ));
  });

  it("copies without LDAP filter when none is given", async () => {
    api.copyIntoDomainAddressBook.mockResolvedValue({ taskId: "6d3bb34e" });
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=copyFrom" }]);
    unfold();
    fireEvent.click(screen.getByTitle("domains.addressBookCounts.copy.title"));
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.copy.sourceDomain"), { target: { value: "students.school.org" } });
    fireEvent.click(screen.getByRole("button", { name: "domains.addressBookCounts.copy.submit" }));

    await waitFor(() => expect(api.copyIntoDomainAddressBook).toHaveBeenCalledWith(
      "linagora.com", "dab", "students.school.org", undefined
    ));
  });

  it.each([
    ["not a domain", "domains.addressBookCounts.copy.invalidSourceDomain"],
    ["Linagora.com", "domains.addressBookCounts.copy.sameDomain"],
  ])("refuses the source domain %s", (sourceDomain, problem) => {
    renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=copyFrom" }]);
    unfold();
    fireEvent.click(screen.getByTitle("domains.addressBookCounts.copy.title"));
    fireEvent.change(screen.getByLabelText("domains.addressBookCounts.copy.sourceDomain"), { target: { value: sourceDomain } });

    expect(screen.getByText(problem)).not.toBeNull();
    expect((screen.getByRole("button", { name: "domains.addressBookCounts.copy.submit" }) as HTMLButtonElement).disabled).toBe(true);
  });

  describe("a refused clear or copy", () => {
    const addressBookMissing = () =>
      new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 404, statusText: "Not Found", headers: {}, config: { headers: new AxiosHeaders() },
        data: { statusCode: 404, type: "notFound", message: "Address book does not exist" },
      });

    it("is shown in the clear dialog with the server message, the typed values kept", async () => {
      api.clearDomainAddressBook.mockRejectedValue(addressBookMissing());
      renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab/contacts" }]);
      unfold();
      fireEvent.click(screen.getByTitle("domains.addressBookCounts.clear.title"));
      fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "linagora.com" } });
      fireEvent.click(screen.getByRole("button", { name: "domains.addressBookCounts.clear.submit" }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("domains.addressBookCounts.clear.error");
      expect(alert.textContent).toContain("Address book does not exist");
      expect((screen.getByLabelText("confirm.typeToConfirm") as HTMLInputElement).value).toBe("linagora.com");
      expect(ui.toast).not.toHaveBeenCalled();
      expect(ui.taskCreatedToast).not.toHaveBeenCalled();
    });

    it("is cleared once the clear dialog is closed", async () => {
      api.clearDomainAddressBook.mockRejectedValue(addressBookMissing());
      renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab/contacts" }]);
      unfold();
      fireEvent.click(screen.getByTitle("domains.addressBookCounts.clear.title"));
      fireEvent.change(screen.getByLabelText("confirm.typeToConfirm"), { target: { value: "linagora.com" } });
      fireEvent.click(screen.getByRole("button", { name: "domains.addressBookCounts.clear.submit" }));
      await screen.findByRole("alert");

      fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
      fireEvent.click(screen.getByTitle("domains.addressBookCounts.clear.title"));

      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("is shown in the copy dialog with the server message, the typed values kept", async () => {
      api.copyIntoDomainAddressBook.mockRejectedValue(addressBookMissing());
      renderWith([{ endpoint: "/domains/{domain}/addressbooks/dab?action=copyFrom" }]);
      unfold();
      fireEvent.click(screen.getByTitle("domains.addressBookCounts.copy.title"));
      fireEvent.change(screen.getByLabelText("domains.addressBookCounts.copy.sourceDomain"), { target: { value: "students.school.org" } });
      fireEvent.click(screen.getByRole("button", { name: "domains.addressBookCounts.copy.submit" }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("domains.addressBookCounts.copy.error");
      expect(alert.textContent).toContain("Address book does not exist");
      expect((screen.getByLabelText("domains.addressBookCounts.copy.sourceDomain") as HTMLInputElement).value).toBe("students.school.org");
      expect(ui.toast).not.toHaveBeenCalled();
      expect(ui.taskCreatedToast).not.toHaveBeenCalled();
    });
  });

  describe("import into the domain address book", () => {
    const VCARD = "BEGIN:VCARD\r\nVERSION:3.0\r\nUID:1\r\nFN:Jane\r\nEND:VCARD\r\n";
    const IMPORT_AND_COUNT = [
      { endpoint: "/domains/{domain}/addressbooks/dab?action=import" },
      { endpoint: "/domains/{domain}/addressbooks/dab/contactCount" },
    ];

    const pick = (content: string) => {
      const input = document.querySelector("input[type=file]") as HTMLInputElement;
      fireEvent.change(input, { target: { files: [new File([content], "contacts.vcf", { type: "text/vcard" })] } });
    };

    const notFound = (message = "Domain unknown.com does not exist") =>
      new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 404, statusText: "Not Found", headers: {}, config: { headers: new AxiosHeaders() },
        data: { statusCode: 404, type: "notFound", message },
      });

    it("is offered while the domain has no dab, then shows the dab the import created", async () => {
      // No "dab" yet: its counter cannot be read until the import creates it
      api.getDomainAddressBookContactCount
        .mockRejectedValueOnce(new Error("Address book does not exist"))
        .mockResolvedValue({ count: 1 });
      api.importDomainAddressBook.mockResolvedValue({ taskId: "6d3bb34e" });
      ui.getTaskDetail.mockResolvedValue({ status: "completed" });
      renderWith(IMPORT_AND_COUNT);
      unfold();
      await waitFor(() => expect(api.getDomainAddressBookContactCount).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("1")).toBeNull();

      pick(VCARD);

      await waitFor(() => expect(api.importDomainAddressBook).toHaveBeenCalledWith("linagora.com", "dab", VCARD));
      expect(ui.taskCreatedToast).toHaveBeenCalledWith("6d3bb34e", undefined, expect.anything());
      expect(await screen.findByText("1", undefined, { timeout: 4000 })).not.toBeNull();
      expect(api.getDomainAddressBookContactCount).toHaveBeenCalledTimes(2);
    });

    it("refuses a file holding no contact without any request", async () => {
      renderWith(IMPORT_AND_COUNT);
      unfold();

      pick("   \n");

      await waitFor(() => expect(ui.toast).toHaveBeenCalledWith({ title: "domains.addressBookCounts.errorImportEmpty" }));
      expect(api.importDomainAddressBook).not.toHaveBeenCalled();
    });

    it("reports a 404 for a missing dab with the generic title", async () => {
      // A server that does not create a missing "dab" on import
      api.importDomainAddressBook.mockRejectedValue(notFound("Address book does not exist"));
      renderWith(IMPORT_AND_COUNT);
      unfold();

      pick(VCARD);

      await waitFor(() => expect(ui.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "domains.addressBookCounts.errorImport" })
      ));
      expect(ui.toast).not.toHaveBeenCalledWith(
        expect.objectContaining({ title: "domains.addressBookCounts.errorImportUnknownDomain" })
      );
    });

    it("reports a 404 naming the domain as an unknown domain", async () => {
      api.importDomainAddressBook.mockRejectedValue(notFound());
      renderWith(IMPORT_AND_COUNT);
      unfold();

      pick(VCARD);

      await waitFor(() => expect(ui.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "domains.addressBookCounts.errorImportUnknownDomain" })
      ));
      expect(ui.taskCreatedToast).not.toHaveBeenCalled();
    });

    it("keeps the generic title for other failures", async () => {
      api.importDomainAddressBook.mockRejectedValue(new Error("boom"));
      renderWith(IMPORT_AND_COUNT);
      unfold();

      pick(VCARD);

      await waitFor(() => expect(ui.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "domains.addressBookCounts.errorImport" })
      ));
    });
  });
});
