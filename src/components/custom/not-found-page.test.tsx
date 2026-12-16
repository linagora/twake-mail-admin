// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import NotFoundPage from "./not-found-page";

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/health-check" element={<p>health</p>} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  </MemoryRouter>
);

afterEach(cleanup);

describe("not found page", () => {
  it("names the page as not found, in the heading and the tab title", () => {
    renderAt("/does-not-exist");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("notFound.title");
    expect(document.title).toContain("notFound.title");
  });

  it("says no page is at the address and links back to the health check", () => {
    renderAt("/domains/open-paas.org");
    expect(screen.getByRole("alert").textContent).toContain("notFound.missing");
    expect(screen.getByRole("link", { name: "notFound.back" }).getAttribute("href")).toBe("/health-check");
  });
});
