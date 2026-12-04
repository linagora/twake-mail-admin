// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { fakeRsaPem } from "../dkim-key.fixtures";

const api = vi.hoisted(() => ({
  getDomainDkim: vi.fn(),
  updateDomainDkim: vi.fn(),
  deleteDomainDkim: vi.fn(),
}));

vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => async () => true }));
vi.mock("../api-client", () => api);

import DomainDkim from "./domain-dkim";

const DOMAIN = "linagora.com";
const CONFIGURATION = {
  selector: "s1",
  publicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA",
  dnsRecord: { name: "s1._domainkey.linagora.com", type: "TXT", value: "v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA" },
};

const toggle = () => screen.getByRole("button", { name: /domains.dkim.title/ });
const confirmButton = () => screen.getByRole("button", { name: "common.confirm" }) as HTMLButtonElement;

async function openSection() {
  render(<DomainDkim domain={DOMAIN} />);
  fireEvent.click(toggle());
  await waitFor(() => expect(api.getDomainDkim).toHaveBeenCalledWith(DOMAIN));
}

async function openDialog(label: string) {
  fireEvent.click(await screen.findByRole("button", { name: label }));
  return screen.findByRole("dialog");
}

function provideKey(pem: string) {
  fireEvent.click(screen.getByLabelText("domains.dkim.keySourceOption.provide"));
  fireEvent.change(screen.getByLabelText("domains.dkim.privateKey"), { target: { value: pem } });
}

beforeEach(() => {
  sessionStorage.clear();
  Object.values(api).forEach((fn) => fn.mockReset());
  api.getDomainDkim.mockResolvedValue(null);
  api.updateDomainDkim.mockResolvedValue(undefined);
  api.deleteDomainDkim.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe("domain DKIM: read state", () => {
  it("says outgoing emails are not signed when the domain has no configuration", async () => {
    await openSection();

    expect(await screen.findByText("domains.dkim.empty")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "domains.dkim.delete" })).toBeNull();
  });

  it("shows the DNS record to publish, never a private key", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    await openSection();

    expect(await screen.findByText(CONFIGURATION.dnsRecord.name)).toBeTruthy();
    expect(screen.getByText(CONFIGURATION.dnsRecord.value)).toBeTruthy();
    expect(screen.getByText("domains.dkim.privateKeyNeverShown")).toBeTruthy();
    expect(screen.getByRole("button", { name: "domains.dkim.rotate" })).toBeTruthy();
  });

  it("says the feature is not available on a server without the DKIM routes", async () => {
    api.getDomainDkim.mockRejectedValue({ response: { status: 404, data: { message: "GET /domains/linagora.com/dkim can not be found" } } });
    await openSection();

    expect((await screen.findByRole("status")).textContent).toContain("domains.dkim.unavailableTitle");
    expect(screen.queryByRole("button", { name: "domains.dkim.configure" })).toBeNull();
  });
});

describe("domain DKIM: configure", () => {
  it("asks the server to generate the key by default", async () => {
    await openSection();
    await openDialog("domains.dkim.configure");

    fireEvent.click(confirmButton());

    await waitFor(() => expect(api.updateDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s1" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.getDomainDkim).toHaveBeenCalledTimes(2);
  });

  it("sends a provided key of an accepted size, and masks it in the curl preview", async () => {
    const pem = fakeRsaPem(2048);
    await openSection();
    const dialog = await openDialog("domains.dkim.configure");

    provideKey(pem);
    const preview = dialog.querySelector("pre")!.textContent;
    expect(preview).toContain('"privateKey":"***"');
    expect(preview).not.toContain(pem.split("\n")[1]);
    fireEvent.click(confirmButton());

    await waitFor(() => expect(api.updateDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s1", privateKey: pem }));
  });

  it("refuses an invalid selector on the field", async () => {
    await openSection();
    await openDialog("domains.dkim.configure");

    fireEvent.change(screen.getByLabelText("domains.dkim.selector"), { target: { value: "s_1" } });

    expect(screen.getByText("domains.dkim.selectorProblem.invalid")).toBeTruthy();
    expect(confirmButton().disabled).toBe(true);
  });
});

describe("domain DKIM: key size", () => {
  it.each([
    [512, "domains.dkim.keySizeProblem.tooSmall"],
    [8192, "domains.dkim.keySizeProblem.tooLarge"],
  ])("refuses a %i-bit key on the field, without sending it", async (bits, message) => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    await openSection();
    await openDialog("domains.dkim.rotate");

    provideKey(fakeRsaPem(bits, "pkcs1"));

    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(confirmButton().disabled).toBe(true);
    fireEvent.submit(confirmButton().closest("form")!);
    expect(api.updateDomainDkim).not.toHaveBeenCalled();
  });

  it("sends a key it cannot read, and keeps the dialog and the typed key on the server's 400", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    api.updateDomainDkim.mockRejectedValue(
      new AxiosError("Request failed with status code 400", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { statusCode: 400, type: "InvalidArgument", message: "The RSA private key must be at most 4096 bits" },
      }),
    );
    await openSection();
    await openDialog("domains.dkim.rotate");
    const unreadable = "-----BEGIN PRIVATE KEY-----\nnot a key\n-----END PRIVATE KEY-----";

    provideKey(unreadable);
    expect(confirmButton().disabled).toBe(false);
    fireEvent.click(confirmButton());

    expect(await screen.findByText("The RSA private key must be at most 4096 bits")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect((screen.getByLabelText("domains.dkim.privateKey") as HTMLTextAreaElement).value).toBe(unreadable);
    expect(api.updateDomainDkim).toHaveBeenCalledWith(DOMAIN, { selector: "s2", privateKey: unreadable });
    // The current configuration is not reloaded, hence still shown
    expect(api.getDomainDkim).toHaveBeenCalledTimes(1);
    expect(screen.getByText(CONFIGURATION.dnsRecord.name)).toBeTruthy();
  });
});

describe("domain DKIM: rotate and delete", () => {
  it("suggests a new selector and warns that the current record stops matching", async () => {
    api.getDomainDkim.mockResolvedValue(CONFIGURATION);
    await openSection();
    const dialog = await openDialog("domains.dkim.rotate");

    expect((screen.getByLabelText("domains.dkim.selector") as HTMLInputElement).value).toBe("s2");
    expect(dialog.textContent).toContain("domains.dkim.rotateWarning");
  });

  it("deletes the configuration and shows the empty state", async () => {
    api.getDomainDkim.mockResolvedValueOnce(CONFIGURATION).mockResolvedValueOnce(null);
    await openSection();

    fireEvent.click(await screen.findByRole("button", { name: "domains.dkim.delete" }));

    await waitFor(() => expect(api.deleteDomainDkim).toHaveBeenCalledWith(DOMAIN));
    expect(await screen.findByText("domains.dkim.empty")).toBeTruthy();
  });
});
