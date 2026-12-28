import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));

vi.mock("@/lib/apiClient", () => ({
  apiClient: { get: http.get, post: http.post, put: http.put, patch: vi.fn(), delete: http.delete },
  getRaw: vi.fn(),
}));

import {
  bindTeamMailboxSpace,
  clearDomainAddressBook,
  copyIntoDomainAddressBook,
  exportDomainAddressBook,
  getDomainAddressBookContactCount,
  getDomainDkim,
  getDomainSignatureTemplates,
  getTeamMailboxMailReception,
  storeDomainDkim,
  getTeamMailboxSpace,
  importDomainAddressBook,
  reindexDomainContactAutocomplete,
  MAIL_RECEPTION_UNAVAILABLE,
  renameTeamMailbox,
  restoreTeamMailboxDeletedMessages,
  TWAKE_SPACE_UNAVAILABLE,
} from "./api-client";

describe("team mailbox rename", () => {
  beforeEach(() => {
    http.post.mockReset();
    http.post.mockResolvedValue(undefined);
  });

  it("posts the new name in the path, with no body", async () => {
    await renameTeamMailbox("example.com", "marketting", "communication");
    expect(http.post).toHaveBeenCalledWith("/domains/example.com/team-mailboxes/marketting/rename/communication");
  });

  it("encodes both names", async () => {
    await renameTeamMailbox("example.com", "#a", "b/c");
    expect(http.post).toHaveBeenCalledWith("/domains/example.com/team-mailboxes/%23a/rename/b%2Fc");
  });
});

describe("team mailbox space", () => {
  const notFound = (message: string) => Object.assign(new Error(message), { response: { status: 404, data: { statusCode: 404, type: "notFound", message } } });

  beforeEach(() => {
    http.get.mockReset();
  });

  it("reads the space of the team mailbox", async () => {
    const space = { organizationId: "org-1", spaceId: "11111111-1111-1111-1111-111111111111", deletedAt: null };
    http.get.mockResolvedValue(space);
    await expect(getTeamMailboxSpace("example.com", "sales")).resolves.toEqual(space);
    expect(http.get).toHaveBeenCalledWith("/domains/example.com/team-mailboxes/sales/space");
  });

  it("reads the 404 of the extension as a team mailbox bound to no space", async () => {
    http.get.mockRejectedValue(notFound("The team mailbox is bound to no space"));
    await expect(getTeamMailboxSpace("example.com", "sales")).resolves.toBeNull();
  });

  it("reads the 404 of a missing route as a server without the Twake Space extension", async () => {
    http.get.mockRejectedValue(notFound("GET /domains/example.com/team-mailboxes/sales/space can not be found"));
    await expect(getTeamMailboxSpace("example.com", "sales")).resolves.toBe(TWAKE_SPACE_UNAVAILABLE);
  });

  it("lets any other failure through", async () => {
    const failure = Object.assign(new Error("boom"), { response: { status: 500, data: {} } });
    http.get.mockRejectedValue(failure);
    await expect(getTeamMailboxSpace("example.com", "sales")).rejects.toBe(failure);
  });
});

describe("team mailbox space binding", () => {
  const SPACE_ID = "11111111-1111-1111-1111-111111111111";
  const JSON_HEADERS = { headers: { "Content-Type": "application/json" } };

  beforeEach(() => {
    http.put.mockReset();
    http.put.mockResolvedValue(undefined);
  });

  it("binds to a live space through the route of the domain", async () => {
    const binding = { organizationId: "org-1", spaceId: SPACE_ID };
    await bindTeamMailboxSpace("example.com", "sales", binding);
    expect(http.put).toHaveBeenCalledWith("/domains/example.com/team-mailboxes/sales/space", binding, JSON_HEADERS);
  });

  it("binds to a deleted space through the route of the platform operator, which accepts deletedAt", async () => {
    const binding = { organizationId: "org-1", spaceId: SPACE_ID, deletedAt: "2026-10-01T08:00:00Z" };
    await bindTeamMailboxSpace("example.com", "sales", binding);
    expect(http.put).toHaveBeenCalledWith("/spaces/bindings/example.com/sales", binding, JSON_HEADERS);
  });

  it("encodes the domain and the name in the route of the platform operator", async () => {
    await bindTeamMailboxSpace("example.com", "a/b", { organizationId: "org-1", spaceId: SPACE_ID, deletedAt: "2026-10-01T08:00:00Z" });
    expect(http.put.mock.calls[0][0]).toBe("/spaces/bindings/example.com/a%2Fb");
  });
});

describe("team mailbox mail reception", () => {
  const notFound = (message: string) => Object.assign(new Error(message), { response: { status: 404, data: { statusCode: 404, type: "notFound", message } } });

  beforeEach(() => {
    http.get.mockReset();
  });

  it("reads the status of the setting", async () => {
    http.get.mockResolvedValue({ enabled: false });
    await expect(getTeamMailboxMailReception("example.com", "sales", "remote-mail-reception")).resolves.toEqual({ enabled: false });
    expect(http.get).toHaveBeenCalledWith("/domains/example.com/team-mailboxes/sales/remote-mail-reception");
  });

  it("reads the 404 of a missing route as a server without the feature", async () => {
    http.get.mockRejectedValue(notFound("GET /domains/example.com/team-mailboxes/sales/mail-reception can not be found"));
    await expect(getTeamMailboxMailReception("example.com", "sales", "mail-reception")).resolves.toBe(MAIL_RECEPTION_UNAVAILABLE);
  });

  it("lets the 404 of an unknown team mailbox through", async () => {
    const failure = notFound("Team mailbox sales@example.com can not be found");
    http.get.mockRejectedValue(failure);
    await expect(getTeamMailboxMailReception("example.com", "sales", "mail-reception")).rejects.toBe(failure);
  });
});

describe("domain signature templates", () => {
  const template = { language: "en", textSignature: "Regards", htmlSignature: "<p>Regards</p>" };

  beforeEach(() => {
    http.get.mockReset();
  });

  it("reads the signature templates of the domain", async () => {
    http.get.mockResolvedValue({ signatures: [template] });
    await expect(getDomainSignatureTemplates("linagora.com")).resolves.toEqual([template]);
    expect(http.get).toHaveBeenCalledWith("/domains/linagora.com/signature-templates");
  });

  it("reads no signature template when the domain has none", async () => {
    http.get.mockRejectedValue({ response: { status: 404 } });
    await expect(getDomainSignatureTemplates("linagora.com")).resolves.toEqual([]);
  });

  it("propagates other errors", async () => {
    const error = { response: { status: 500 } };
    http.get.mockRejectedValue(error);
    await expect(getDomainSignatureTemplates("linagora.com")).rejects.toBe(error);
  });

  it("propagates the 404 of a server without the signature template routes", async () => {
    const error = { response: { status: 404, data: { message: "GET /domains/linagora.com/signature-templates can not be found" } } };
    http.get.mockRejectedValue(error);
    await expect(getDomainSignatureTemplates("linagora.com")).rejects.toBe(error);
  });
});

describe("domain address book contact count", () => {
  beforeEach(() => {
    http.get.mockReset().mockResolvedValue({ count: 805 });
  });

  it("reads the count of the domain address book", async () => {
    await expect(getDomainAddressBookContactCount("linagora.com", "dab")).resolves.toEqual({ count: 805 });
    expect(http.get).toHaveBeenCalledWith("/domains/linagora.com/addressbooks/dab/contactCount");
  });

  it("reads the count of the domain members", async () => {
    await getDomainAddressBookContactCount("linagora.com", "domain-members");
    expect(http.get).toHaveBeenCalledWith("/domains/linagora.com/addressbooks/domain-members/contactCount");
  });

  it("encodes the domain", async () => {
    await getDomainAddressBookContactCount("a/b", "dab");
    expect(http.get).toHaveBeenCalledWith("/domains/a%2Fb/addressbooks/dab/contactCount");
  });
});

describe("domain address book export and import", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("exports the address book as a vCard blob", async () => {
    const vcards = new Blob(["BEGIN:VCARD"]);
    http.post.mockResolvedValue(vcards);

    await expect(exportDomainAddressBook("linagora.com", "domain-members")).resolves.toBe(vcards);
    expect(http.post).toHaveBeenCalledWith(
      "/domains/linagora.com/addressbooks/domain-members?action=export",
      undefined,
      { headers: { Accept: "text/vcard" }, responseType: "blob" }
    );
  });

  it("imports vCards as the raw body and returns the task", async () => {
    http.post.mockResolvedValue({ taskId: "6d3bb34e" });

    await expect(importDomainAddressBook("a/b", "dab", "BEGIN:VCARD")).resolves.toEqual({ taskId: "6d3bb34e" });
    expect(http.post).toHaveBeenCalledWith(
      "/domains/a%2Fb/addressbooks/dab?action=import",
      "BEGIN:VCARD",
      { headers: { "Content-Type": "text/vcard" } }
    );
  });
});

describe("domain address book clear", () => {
  beforeEach(() => {
    http.delete.mockReset();
    http.delete.mockResolvedValue({ taskId: "6d3bb34e" });
  });

  it("clears all the contacts and returns the task", async () => {
    await expect(clearDomainAddressBook("a/b", "dab")).resolves.toEqual({ taskId: "6d3bb34e" });
    expect(http.delete).toHaveBeenCalledWith("/domains/a%2Fb/addressbooks/dab/contacts");
  });

  it("restricts the clear to a source domain", async () => {
    await clearDomainAddressBook("school.org", "dab", "student.school.org");
    expect(http.delete).toHaveBeenCalledWith(
      "/domains/school.org/addressbooks/dab/contacts?sourceDomain=student.school.org"
    );
  });
});

describe("domain address book copy", () => {
  beforeEach(() => {
    http.post.mockReset();
    http.post.mockResolvedValue({ taskId: "6d3bb34e" });
  });

  it("copies the users of the source domain and returns the task", async () => {
    await expect(copyIntoDomainAddressBook("a/b", "dab", "students.school.org")).resolves.toEqual({ taskId: "6d3bb34e" });
    expect(http.post).toHaveBeenCalledWith(
      "/domains/a%2Fb/addressbooks/dab?action=copyFrom&sourceDomain=students.school.org"
    );
  });

  it("encodes the LDAP filter", async () => {
    await copyIntoDomainAddressBook("teachers.school.org", "dab", "students.school.org", "(employeeType=student)");
    expect(http.post).toHaveBeenCalledWith(
      "/domains/teachers.school.org/addressbooks/dab?action=copyFrom&sourceDomain=students.school.org&ldapFilter=%28employeeType%3Dstudent%29"
    );
  });
});

describe("team mailbox vault restore", () => {
  beforeEach(() => {
    http.post.mockReset();
    http.post.mockResolvedValue({ taskId: "6d3bb34e" });
  });

  // WebAdmin restores everything and refuses any body with a 400, even {} or null
  it("schedules the restore of all deleted messages without any body", async () => {
    await expect(restoreTeamMailboxDeletedMessages("example.com", "sales")).resolves.toEqual({ taskId: "6d3bb34e" });

    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post.mock.calls[0]).toEqual(["/deletedMessages/teamMailbox/sales%40example.com?action=restore"]);
  });
});

describe("domain DKIM", () => {
  const notFound = (message: string) => ({ response: { status: 404, data: { statusCode: 404, type: "notFound", message } } });
  const configuration = {
    selector: "s1",
    publicKey: "MIIB",
    dnsRecord: { name: "s1._domainkey.linagora.com", type: "TXT", value: "v=DKIM1; k=rsa; p=MIIB" },
  };

  beforeEach(() => {
    http.get.mockReset();
    http.put.mockReset();
  });

  it("reads the DKIM configuration of the domain", async () => {
    http.get.mockResolvedValue(configuration);
    await expect(getDomainDkim("linagora.com")).resolves.toEqual(configuration);
    expect(http.get).toHaveBeenCalledWith("/domains/linagora.com/dkim");
  });

  it("reads no configuration when the domain has none", async () => {
    http.get.mockRejectedValue(notFound("No DKIM configuration found for domain 'linagora.com'"));
    await expect(getDomainDkim("linagora.com")).resolves.toBeNull();
  });

  it("propagates the 404 of an unknown domain", async () => {
    const error = notFound("Domain 'linagora.com' does not exist");
    http.get.mockRejectedValue(error);
    await expect(getDomainDkim("linagora.com")).rejects.toBe(error);
  });

  it("propagates the 404 of a server without the DKIM routes", async () => {
    const error = notFound("GET /domains/linagora.com/dkim can not be found");
    http.get.mockRejectedValue(error);
    await expect(getDomainDkim("linagora.com")).rejects.toBe(error);
  });

  it("stores a configuration without private key for the server to generate one", async () => {
    http.put.mockResolvedValue(undefined);
    await storeDomainDkim("linagora.com", { selector: "s2" });
    expect(http.put).toHaveBeenCalledWith("/domains/linagora.com/dkim", { selector: "s2" }, { headers: { "Content-Type": "application/json" } });
  });
});

describe("contact autocomplete reindexing of a domain", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("asks the side service to reindex the domain, URL encoded, without a body", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    await expect(reindexDomainContactAutocomplete("a b.org")).resolves.toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/domains/a%20b.org/contacts/autocomplete?task=reindex");
  });
});
