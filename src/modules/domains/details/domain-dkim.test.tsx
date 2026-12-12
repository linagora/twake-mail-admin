// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { fakeRsaPem } from "../dkim-key.fixtures";

const api = vi.hoisted(() => ({
  getDomainDkim: vi.fn(),
  storeDomainDkim: vi.fn(),
  deleteDomainDkim: vi.fn(),
}));
const confirm = vi.hoisted(() => vi.fn());
type Allowed = (verb: string) => boolean;
const allowed = vi.hoisted(() => ({ value: (() => true) as Allowed }));

vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: (verb: string) => allowed.value(verb) }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => confirm }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("../api-client", () => api);

import DomainDkim from "./domain-dkim";

const DOMAIN = "example.com";
const CONFIGURATION = {
  selector: "s1",
  publicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA",
  dnsRecord: { name: "s1._domainkey.example.com", type: "TXT", value: `v=DKIM1; k=rsa; p=${"A".repeat(300)}` },
};
const notFound = (message: string) =>
  Object.assign(new Error(message), { response: { status: 404, data: { statusCode: 404, type: "notFound", message } } });
const badRequest = (message: string) =>
  Object.assign(new Error(message), { response: { status: 400, data: { statusCode: 400, type: "InvalidArgument", message } } });

const renderSection = () => render(<DomainDkim domain={DOMAIN} defaultOpen />);

const selectorField = () => screen.getByLabelText("domains.dkim.selector") as HTMLInputElement;
const submit = (name: string) => fireEvent.submit(screen.getByRole("button", { name }).closest("form")!);

beforeEach(() => {
  sessionStorage.clear();
  allowed.value = () => true;
  api.getDomainDkim.mockReset();
  api.storeDomainDkim.mockReset();
  api.deleteDomainDkim.mockReset();
  confirm.mockReset();
});

afterEach(cleanup);

describe("domain DKIM: read state", () => {
  it("says a domain without configuration is not signed, and offers to configure it", async () => {
    api.getDomainDkim.mockResolvedValue(null);
    renderSection();

    expect(await screen.findByText("domains.dkim.empty")).not.toBeNull();
    expect(screen.getByRole("button", { name: "domains.dkim.configure" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "domains.dkim.rotate" })).toBeNull();
    expect(screen.getByText("domains.dkim.privateKeyNeverShown")).not.toBeNull();
  });

  it("shows the DNS record to publish, the split hint of a long value, and the public key", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    renderSection();

    expect(await screen.findByText(CONFIGURATION.dnsRecord.name)).not.toBeNull();
    expect(screen.getByText(CONFIGURATION.dnsRecord.value)).not.toBeNull();
    expect(screen.getByText("TXT")).not.toBeNull();
    expect(screen.getByText("domains.dkim.splitHint")).not.toBeNull();
    expect(screen.getByText(/^s1\._domainkey IN TXT \(/)).not.toBeNull();
    expect(screen.getByText(CONFIGURATION.publicKey)).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "domains.dkim.copy" }).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByRole("button", { name: "domains.dkim.rotate" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "domains.dkim.delete" })).not.toBeNull();
  });

  it("says the feature is missing on a server without the DKIM routes", async () => {
    api.getDomainDkim.mockRejectedValue(notFound("GET /domains/example.com/dkim can not be found"));
    renderSection();

    expect(await screen.findByText("domains.dkim.unavailableTitle")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "domains.dkim.configure" })).toBeNull();
  });

  it("shows any other failure as an error", async () => {
    api.getDomainDkim.mockRejectedValue(notFound("Domain 'example.com' does not exist"));
    renderSection();

    expect(await screen.findByText("Domain 'example.com' does not exist")).not.toBeNull();
    expect(screen.queryByText("domains.dkim.empty")).toBeNull();
  });

  it("is not shown when the profile cannot read it", () => {
    allowed.value = (verb) => verb !== "GET";
    renderSection();

    expect(screen.queryByText("domains.dkim.title")).toBeNull();
    expect(api.getDomainDkim).not.toHaveBeenCalled();
  });

  it("offers neither configure nor delete without their permissions", async () => {
    allowed.value = (verb) => verb === "GET";
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    renderSection();

    await screen.findByText(CONFIGURATION.dnsRecord.name);
    expect(screen.queryByRole("button", { name: "domains.dkim.rotate" })).toBeNull();
    expect(screen.queryByRole("button", { name: "domains.dkim.delete" })).toBeNull();
  });
});

describe("domain DKIM: configure", () => {
  const openConfigure = async () => {
    api.getDomainDkim.mockResolvedValue(null);
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.configure" }));
  };

  it("has the server generate a key by default, then shows the record to publish", async () => {
    await openConfigure();
    api.storeDomainDkim.mockResolvedValue(undefined);
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);

    expect(screen.getByText("domains.dkim.configureTitle")).not.toBeNull();
    expect(selectorField().value).toBe("s1");
    expect(screen.getByText(`curl -XPUT /domains/example.com/dkim -H "Content-Type: application/json" -d '{"selector":"s1"}'`)).not.toBeNull();
    submit("domains.dkim.configure");

    await vi.waitFor(() => expect(api.storeDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s1" }));
    expect(await screen.findByText(CONFIGURATION.dnsRecord.name)).not.toBeNull();
    expect(screen.queryByText("domains.dkim.configureTitle")).toBeNull();
  });

  it("sends a provided private key, masked in the command preview", async () => {
    await openConfigure();
    api.storeDomainDkim.mockResolvedValue(undefined);
    const pem = "-----BEGIN PRIVATE KEY-----\nMIIE\n-----END PRIVATE KEY-----\n";

    fireEvent.click(screen.getByLabelText("domains.dkim.provideKey"));
    const submitButton = screen.getByRole("button", { name: "domains.dkim.configure" }) as HTMLButtonElement;
    expect(submitButton.closest("form")!.querySelector("button[type=submit]")!.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("domains.dkim.privateKey"), { target: { value: pem } });

    expect(screen.getByText(/"privateKey":"\*\*\*"/)).not.toBeNull();
    expect(screen.queryByText(/MIIE/, { selector: "code" })).toBeNull();
    submit("domains.dkim.configure");

    await vi.waitFor(() => expect(api.storeDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s1", privateKey: pem }));
  });

  it("refuses an invalid selector on the field and sends nothing", async () => {
    await openConfigure();

    fireEvent.change(selectorField(), { target: { value: "bad selector" } });

    expect(screen.getByText("domains.dkim.invalidSelector")).not.toBeNull();
    expect(selectorField().getAttribute("aria-invalid")).toBe("true");
    submit("domains.dkim.configure");
    expect(api.storeDomainDkim).not.toHaveBeenCalled();
  });

  it("refuses a selector whose DNS record name would exceed 253 characters", async () => {
    await openConfigure();

    fireEvent.change(selectorField(), { target: { value: "a".repeat(240) } });

    expect(screen.getByText("domains.dkim.selectorTooLong")).not.toBeNull();
  });

  it("keeps the dialog open with the server message on a 400", async () => {
    await openConfigure();
    api.storeDomainDkim.mockRejectedValue(badRequest("Invalid 'privateKey': not an RSA key"));
    fireEvent.click(screen.getByLabelText("domains.dkim.provideKey"));
    fireEvent.change(screen.getByLabelText("domains.dkim.privateKey"), { target: { value: "garbage" } });

    submit("domains.dkim.configure");

    expect(await screen.findByText("Invalid 'privateKey': not an RSA key")).not.toBeNull();
    expect(screen.getByText("domains.dkim.configureTitle")).not.toBeNull();
    expect(selectorField().value).toBe("s1");
  });
});

describe("domain DKIM: key size", () => {
  const provideKey = async (pem: string) => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.rotate" }));
    fireEvent.click(screen.getByLabelText("domains.dkim.provideKey"));
    fireEvent.change(screen.getByLabelText("domains.dkim.privateKey"), { target: { value: pem } });
  };

  it.each([
    [512, "domains.dkim.keySizeProblem.tooSmall"],
    [8192, "domains.dkim.keySizeProblem.tooLarge"],
  ])("refuses a %i-bit key on the field, without sending it", async (bits, message) => {
    await provideKey(fakeRsaPem(bits, "pkcs1"));

    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(screen.getByLabelText("domains.dkim.privateKey").getAttribute("aria-invalid")).toBe("true");
    submit("domains.dkim.rotate");
    expect(api.storeDomainDkim).not.toHaveBeenCalled();
  });

  it("accepts a key within 1024 to 4096 bits", async () => {
    const pem = fakeRsaPem(2048, "pkcs8");
    api.storeDomainDkim.mockResolvedValue(undefined);
    await provideKey(pem);

    expect(screen.queryByRole("alert")).toBeNull();
    submit("domains.dkim.rotate");
    await vi.waitFor(() => expect(api.storeDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s2", privateKey: pem }));
  });

  it("sends a key it cannot read, and keeps the dialog, the typed key and the current record on the server's 400", async () => {
    const unreadable = "-----BEGIN PRIVATE KEY-----\nnot a key\n-----END PRIVATE KEY-----";
    api.storeDomainDkim.mockRejectedValue(badRequest("The RSA private key must be at most 4096 bits"));
    await provideKey(unreadable);

    submit("domains.dkim.rotate");

    expect(await screen.findByText("The RSA private key must be at most 4096 bits")).not.toBeNull();
    expect(api.storeDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s2", privateKey: unreadable });
    expect((screen.getByLabelText("domains.dkim.privateKey") as HTMLTextAreaElement).value).toBe(unreadable);
    expect(api.getDomainDkim).toHaveBeenCalledTimes(1);
  });
});

describe("domain DKIM: rotate", () => {
  it("warns that the current record is invalidated and suggests a new selector", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    api.storeDomainDkim.mockResolvedValue(undefined);
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.rotate" }));

    expect(screen.getByText("domains.dkim.rotateTitle")).not.toBeNull();
    expect(screen.getByText("domains.dkim.rotateWarning")).not.toBeNull();
    expect(selectorField().value).toBe("s2");
    expect(screen.queryByText("domains.dkim.sameSelector")).toBeNull();

    fireEvent.change(selectorField(), { target: { value: "s1" } });
    expect(screen.getByText("domains.dkim.sameSelector")).not.toBeNull();
    fireEvent.change(selectorField(), { target: { value: "s2" } });

    submit("domains.dkim.rotate");
    await vi.waitFor(() => expect(api.storeDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s2" }));
  });
});

describe("domain DKIM: delete", () => {
  it("confirms naming the domain, then shows the empty state", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    api.deleteDomainDkim.mockResolvedValue(undefined);
    confirm.mockImplementation(async (options: { action: () => Promise<unknown> }) => {
      await options.action();
      return true;
    });
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.delete" }));

    await vi.waitFor(() => expect(api.deleteDomainDkim).toHaveBeenCalledWith(DOMAIN));
    expect(confirm.mock.calls[0][0].header).toBe("domains.dkim.deleteTitle");
    expect(confirm.mock.calls[0][0].destructive).toBe(true);
    expect(await screen.findByText("domains.dkim.empty")).not.toBeNull();
  });

  it("keeps showing the record when the delete fails, the dialog reporting the failure", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    api.deleteDomainDkim.mockRejectedValue(badRequest("boom"));
    const actionFailure = vi.fn();
    // As the confirm provider: a failed action is shown in the dialog, the promise does not reject
    confirm.mockImplementation(async (options: { action: () => Promise<unknown> }) => {
      await options.action().catch(actionFailure);
      return false;
    });
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.delete" }));

    await vi.waitFor(() => expect(actionFailure).toHaveBeenCalled());
    expect(screen.getByText(CONFIGURATION.dnsRecord.name)).not.toBeNull();
    expect(screen.queryByText("domains.dkim.empty")).toBeNull();
  });
});
