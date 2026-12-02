import { describe, expect, it, vi } from "vitest";
import type { TFunction } from "i18next";
import { hasActiveFilter, lastPageAction, pagingLabel, repositoryPaging, requestedPageOf, sizeParam } from "./repository-paging";

const t = ((key: string, options?: Record<string, unknown>) =>
  `${key} ${JSON.stringify(options)}`) as unknown as TFunction;

const noFilter = {
  sender: "", recipient: "", updatedBefore: "", updatedAfter: "", remoteAddress: "", remoteHost: "",
};

describe("repository paging", () => {
  it("detects an active filter", () => {
    expect(hasActiveFilter(noFilter)).toBe(false);
    expect(hasActiveFilter({ ...noFilter, sender: "qa@example.com" })).toBe(true);
  });

  it("counts the whole repository without a filter", () => {
    const paging = repositoryPaging({ page: 1, limit: 2, repositorySize: 3, listed: 2, filtered: false });

    expect(paging).toEqual({ hasMore: true, total: 3, totalPages: 2 });
    expect(pagingLabel(t, 1, paging)).toBe('common.page {"page":1,"totalPages":2,"total":3}');
  });

  it("counts only the listed mails with a filter, not the whole repository", () => {
    const paging = repositoryPaging({ page: 1, limit: 200, repositorySize: 3, listed: 0, filtered: true });

    expect(paging).toEqual({ hasMore: false, total: 0 });
    expect(pagingLabel(t, 1, paging)).toBe('common.pageOf {"page":1,"count":0}');
  });

  it("offers a next page after a full filtered page, whatever the repository size", () => {
    const paging = repositoryPaging({ page: 1, limit: 2, repositorySize: 1, listed: 2, filtered: true });

    expect(paging.hasMore).toBe(true);
    expect(pagingLabel(t, 1, paging)).toBe('common.pageOf {"page":1,"count":2}+');
  });

  it("counts only the listed mails while the repository size is unknown", () => {
    const paging = repositoryPaging({ page: 1, limit: 2, listed: 2, filtered: false });

    expect(paging).toEqual({ hasMore: true, total: 2 });
  });

  it("keeps a known size in the URL, and none when unknown", () => {
    expect(sizeParam(450)).toEqual({ size: "450" });
    expect(sizeParam(undefined)).toEqual({});
  });

  it("offers no last page when the number of pages is unknown", () => {
    const goToPage = vi.fn();

    expect(lastPageAction({ hasMore: true, total: 2 }, goToPage)).toBeUndefined();
    lastPageAction({ hasMore: true, total: 3, totalPages: 2 }, goToPage)!();
    expect(goToPage).toHaveBeenCalledWith(2);
  });
});

describe("the page asked by the URL", () => {
  it.each([[null, 1], ["", 1], ["abc", 1], ["-1", 1], ["0", 1], ["1.5", 1], ["3", 3], ["99999999999999999999", 1]] as const)(
    "reads %s as page %i",
    (value, page) => {
      expect(requestedPageOf(value, 200)).toBe(page);
    },
  );
});
