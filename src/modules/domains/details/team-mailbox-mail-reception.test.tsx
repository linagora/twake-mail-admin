// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";

type IsAllowed = (verb: string, path: string) => boolean;

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  toast: vi.fn(),
  allowed: (() => true) as IsAllowed,
  api: {
    getTeamMailboxMailReception: vi.fn(),
    setTeamMailboxMailReception: vi.fn(),
    MAIL_RECEPTION_UNAVAILABLE: "unavailable",
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: (verb: string, path: string) => mocks.allowed(verb, path) }));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("../api-client", () => mocks.api);

import TeamMailboxMailReception from "./team-mailbox-mail-reception";

const MAIL = "domains.mailReception.mail";
const REMOTE = "domains.mailReception.remote";

const statuses = (mail: boolean, remote: boolean) =>
  mocks.api.getTeamMailboxMailReception.mockImplementation(async (_domain: string, _mailbox: string, kind: string) =>
    ({ enabled: kind === "mail-reception" ? mail : remote }));

const notFound = (message: string) =>
  new AxiosError("Request failed with status code 404", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 404,
    statusText: "Not Found",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { statusCode: 404, type: "notFound", message },
  });

const renderSection = () => render(<TeamMailboxMailReception domain="example.com" mailbox="sales" />);
const switchNamed = (name: string) => screen.findByRole("switch", { name });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.allowed = () => true;
  mocks.api.setTeamMailboxMailReception.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe("team mailbox mail reception", () => {
  it("shows both settings as switches with their state", async () => {
    statuses(true, false);
    renderSection();

    expect((await switchNamed(MAIL)).getAttribute("aria-checked")).toBe("true");
    expect((await switchNamed(REMOTE)).getAttribute("aria-checked")).toBe("false");
    expect(mocks.api.getTeamMailboxMailReception).toHaveBeenCalledWith("example.com", "sales", "mail-reception");
    expect(mocks.api.getTeamMailboxMailReception).toHaveBeenCalledWith("example.com", "sales", "remote-mail-reception");
  });

  it("turns remote mail reception off without confirmation, then reloads the status", async () => {
    statuses(true, true);
    renderSection();
    const remote = await switchNamed(REMOTE);
    statuses(true, false);

    fireEvent.click(remote);

    await waitFor(() => expect(remote.getAttribute("aria-checked")).toBe("false"));
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.api.setTeamMailboxMailReception).toHaveBeenCalledWith("example.com", "sales", "remote-mail-reception", false);
    expect(mocks.toast).toHaveBeenCalledWith({ title: "domains.mailReception.remoteDisabled" });
  });

  it("asks for a confirmation before turning mail reception off", async () => {
    statuses(true, true);
    mocks.confirm.mockResolvedValue(true);
    renderSection();
    const mail = await switchNamed(MAIL);
    statuses(false, true);

    fireEvent.click(mail);

    await waitFor(() => expect(mail.getAttribute("aria-checked")).toBe("false"));
    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.api.setTeamMailboxMailReception).toHaveBeenCalledWith("example.com", "sales", "mail-reception", false);
    expect(mocks.toast).toHaveBeenCalledWith({ title: "domains.mailReception.mailDisabled" });
  });

  it("sends nothing when the confirmation is declined", async () => {
    statuses(true, true);
    mocks.confirm.mockResolvedValue(false);
    renderSection();

    fireEvent.click(await switchNamed(MAIL));

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.setTeamMailboxMailReception).not.toHaveBeenCalled();
  });

  it("turns mail reception back on without confirmation", async () => {
    statuses(false, true);
    renderSection();

    fireEvent.click(await switchNamed(MAIL));

    await waitFor(() => expect(mocks.api.setTeamMailboxMailReception).toHaveBeenCalledWith("example.com", "sales", "mail-reception", true));
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it("says that remote reception has no effect while reception is off, and keeps its switch", async () => {
    statuses(false, true);
    renderSection();

    expect(await switchNamed(REMOTE)).toBeTruthy();
    expect(screen.getByText("domains.mailReception.remoteNoEffect")).toBeTruthy();
  });

  it("does not show the note while reception is on", async () => {
    statuses(true, true);
    renderSection();

    await switchNamed(REMOTE);
    expect(screen.queryByText("domains.mailReception.remoteNoEffect")).toBeNull();
  });

  it("says that the team mailbox or its INBOX was not found on a 404", async () => {
    statuses(true, true);
    mocks.api.setTeamMailboxMailReception.mockRejectedValue(notFound("INBOX not found"));
    renderSection();

    fireEvent.click(await switchNamed(REMOTE));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "domains.mailReception.notFound" })));
  });

  it("hides the section on a server without the routes", async () => {
    mocks.api.getTeamMailboxMailReception.mockResolvedValue("unavailable");
    const { container } = renderSection();

    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("hides the section when neither status may be read", () => {
    mocks.allowed = () => false;
    const { container } = renderSection();

    expect(container.innerHTML).toBe("");
    expect(mocks.api.getTeamMailboxMailReception).not.toHaveBeenCalled();
  });

  it("only reads the allowed status, and disables a switch whose PUT is not allowed", async () => {
    mocks.allowed = (verb, path) => (path.endsWith("/remote-mail-reception") ? verb === "GET" : false);
    statuses(true, true);
    renderSection();

    const remote = (await switchNamed(REMOTE)) as HTMLButtonElement;
    expect(remote.disabled).toBe(true);
    expect(screen.queryByRole("switch", { name: MAIL })).toBeNull();
    expect(mocks.api.getTeamMailboxMailReception).toHaveBeenCalledTimes(1);
  });
});
