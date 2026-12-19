// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
  }),
}));

import ResourceUserStatus from "./resource-user-status";

function renderStatus(status: UserExistsStatus, ofOtherDomain = false) {
  return render(<ResourceUserStatus status={status} ofOtherDomain={ofOtherDomain} domain="open-paas.org" />).container;
}

describe("ResourceUserStatus", () => {
  afterEach(cleanup);

  it("renders nothing while no user is typed", () => {
    expect(renderStatus("idle").textContent).toBe("");
  });

  it.each([
    ["checking", "common.checking"],
    ["exists", "common.userExists"],
    ["not_found", "common.userNotFound"],
    ["invalid", "common.invalidUsername"],
  ] as const)("renders a label for the %s status", (status, label) => {
    expect(renderStatus(status).textContent).toBe(label);
  });

  it("says the user belongs to another domain whatever the status", () => {
    expect(renderStatus("exists", true).textContent).toContain("domains.calendarResources.otherDomain");
  });
});
