// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import i18n from "@/i18n";
import { SectionsProvider } from "@/components/custom/collapsible-section";

const api = vi.hoisted(() => ({ getUserQuota: vi.fn(), getUserVacation: vi.fn() }));
vi.mock("../api-client", () => api);
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));

import { MailUserSummary } from "./user-summary";

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

function renderCountBindingQuota() {
  api.getUserQuota.mockResolvedValue({
    global: null, domain: null, user: { size: null, count: 1000 },
    computed: { size: 50 * 1024 * 1024, count: 1000 },
    occupation: { size: 1126, count: 2, ratio: { size: 0.00002, count: 0.002, max: 0.002 } },
  });
  api.getUserVacation.mockResolvedValue({ enabled: false });
  render(
    <SectionsProvider page="user">
      <MailUserSummary username="bob@example.com" />
    </SectionsProvider>
  );
}

// French separates thousands and units with (narrow) no-break spaces
const withPlainSpaces = (text: string | null) => text?.replace(/\s/g, " ");

describe("mail user summary quota chip", () => {
  it("formats the message counts in English like the Quota section", async () => {
    await i18n.changeLanguage("en");
    renderCountBindingQuota();

    expect(await screen.findByText("Quota: 2 / 1,000 messages (0.2%)")).not.toBeNull();
  });

  it("formats the message counts in French like the Quota section", async () => {
    await i18n.changeLanguage("fr");
    renderCountBindingQuota();

    const chip = await screen.findByText((text) => text.startsWith("Quota"));
    expect(withPlainSpaces(chip.textContent)).toBe("Quota : 2 / 1 000 messages (0,2 %)");
  });
});
