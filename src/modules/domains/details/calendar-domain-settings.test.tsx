// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";

import CalendarDomainSettings, { SettingRow } from "./calendar-domain-settings";

afterEach(cleanup);

describe("calendar domain settings: field labels", () => {
  it("names each setting select after its visible label", () => {
    render(
      <>
        <SettingRow label="User search mode" defaultLabel="Use system default" value="__default__" options={[]} disabled={false} onChange={() => {}} />
        <SettingRow label="Resource search" defaultLabel="Use system default" value="__default__" options={[]} disabled={false} onChange={() => {}} />
      </>,
    );

    expect(screen.getByRole("combobox", { name: "User search mode" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Resource search" })).toBeTruthy();
  });
});

const api = vi.hoisted(() => ({ getDomainSettings: vi.fn(), updateDomainSettings: vi.fn(), reapplyUserSearchMode: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("../api-client", () => api);

describe("calendar domain settings: defaults and help", () => {
  it("gives the value of the system default on each unset setting, and says what each one changes", async () => {
    api.getDomainSettings.mockResolvedValue({
      userSearchMode: null,
      resourceSearchEnabled: false,
      defaultCalendarPublicVisibility: null,
      calendarPublicVisibilitySettingEnabled: null,
      resolved: { userSearchMode: "enabled", resourceSearchEnabled: false, defaultCalendarPublicVisibility: "private", calendarPublicVisibilitySettingEnabled: true },
    });
    render(<CalendarDomainSettings domain="open-paas.org" defaultOpen />);

    const userSearch = await screen.findByRole("combobox", { name: "domains.domainSettings.userSearchMode" });
    expect(userSearch.textContent).toBe('domains.domainSettings.useDefaultWithValue {"value":"domains.domainSettings.userSearchModeOptions.enabled"}');
    const [hintId, effectId] = userSearch.getAttribute("aria-describedby")!.split(" ");
    expect(document.getElementById(hintId)!.textContent).toBe("domains.domainSettings.hints.userSearchMode");
    expect(document.getElementById(effectId)!.textContent).toBe("domains.domainSettings.userSearchModeEffects.default");
    // A stored value: what the system default would be is not known
    expect(screen.getByRole("combobox", { name: "domains.domainSettings.resourceSearchEnabled" }).textContent).toBe("domains.domainSettings.booleanOptions.false");
    expect(screen.queryByText("domains.domainSettings.notSaved")).toBeNull();
  });
});

const LIMITED = {
  userSearchMode: "limited",
  resourceSearchEnabled: null,
  defaultCalendarPublicVisibility: null,
  calendarPublicVisibilitySettingEnabled: null,
  resolved: { userSearchMode: "limited", resourceSearchEnabled: true, defaultCalendarPublicVisibility: "private", calendarPublicVisibilitySettingEnabled: true },
};

const serverError = () => {
  const headers = new AxiosHeaders();
  return new AxiosError("Internal Server Error", "ERR_BAD_RESPONSE", { headers }, undefined, { status: 500, statusText: "", headers, config: { headers }, data: {} });
};

describe("calendar domain settings: access rule of the Domain members address book", () => {
  afterEach(() => vi.clearAllMocks());

  it("says what the picked user search mode does to the Domain members address book", async () => {
    api.getDomainSettings.mockResolvedValue(LIMITED);
    render(<CalendarDomainSettings domain="open-paas.org" defaultOpen />);

    expect(await screen.findByText("domains.domainSettings.userSearchModeEffects.limited")).toBeTruthy();
  });

  it("reapplies the stored user search mode alone", async () => {
    api.getDomainSettings.mockResolvedValue(LIMITED);
    api.reapplyUserSearchMode.mockResolvedValue(undefined);
    render(<CalendarDomainSettings domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByRole("button", { name: "domains.domainSettings.reapply" }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "domains.domainSettings.reapplied" }));
    expect(api.reapplyUserSearchMode).toHaveBeenCalledWith("open-paas.org", "limited");
    expect(api.updateDomainSettings).not.toHaveBeenCalled();
  });

  it("on a 500, says the access rule was not applied and retries the same request", async () => {
    api.getDomainSettings.mockResolvedValue(LIMITED);
    api.reapplyUserSearchMode.mockRejectedValueOnce(serverError()).mockResolvedValueOnce(undefined);
    render(<CalendarDomainSettings domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByRole("button", { name: "domains.domainSettings.reapply" }));

    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    const failure = toast.mock.calls[0][0];
    expect(failure.title).toBe("domains.domainSettings.accessRuleFailed");
    expect(failure.action.props.altText).toBe("domains.domainSettings.retry");

    failure.action.props.onClick();

    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "domains.domainSettings.reapplied" }));
    expect(api.reapplyUserSearchMode).toHaveBeenNthCalledWith(2, "open-paas.org", "limited");
  });

  it("offers no retry for an error other than a 500", async () => {
    api.getDomainSettings.mockResolvedValue(LIMITED);
    api.reapplyUserSearchMode.mockRejectedValue(new Error("network"));
    render(<CalendarDomainSettings domain="open-paas.org" defaultOpen />);

    fireEvent.click(await screen.findByRole("button", { name: "domains.domainSettings.reapply" }));

    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast.mock.calls[0][0].title).toBe("domains.domainSettings.errorReapplying");
    expect(toast.mock.calls[0][0].action).toBeUndefined();
  });
});
