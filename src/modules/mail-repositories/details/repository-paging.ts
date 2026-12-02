import type { TFunction } from "i18next";
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { MailFilters } from "./mail-filters-panel";

export interface RepositoryPaging {
  hasMore: boolean;
  // Mails counted by the label: the whole repository, or only the listed ones when a filter is active
  total: number;
  // Unknown with a filter active: WebAdmin gives no count of the matching mails
  totalPages?: number;
}

interface PagingInput {
  page: number;
  limit: number;
  // Size of the whole repository read from WebAdmin, undefined while unknown (not loaded yet, or not readable)
  repositorySize?: number;
  // Number of mail keys the current page returned
  listed: number;
  filtered: boolean;
}

export const hasActiveFilter = (filters: MailFilters): boolean => Object.values(filters).some(Boolean);

const FILTER_PARAMS: (keyof MailFilters)[] = ["sender", "recipient", "updatedBefore", "updatedAfter", "remoteAddress", "remoteHost"];

// The same, read from the URL parameters of a repository page
export const hasFilterParam = (searchParams: URLSearchParams): boolean => FILTER_PARAMS.some((key) => !!searchParams.get(key));

// Without a known count, only the listed mails are counted
const listedPaging = ({ limit, listed }: PagingInput): RepositoryPaging => ({
  // A full page may be followed by more mails
  hasMore: listed === limit,
  total: listed,
});

const sizedPaging = ({ page, limit }: PagingInput, repositorySize: number): RepositoryPaging => ({
  hasMore: page * limit < repositorySize,
  total: repositorySize,
  totalPages: Math.max(1, Math.ceil(repositorySize / limit)),
});

export const repositoryPaging = (input: PagingInput): RepositoryPaging =>
  input.filtered || input.repositorySize === undefined ? listedPaging(input) : sizedPaging(input, input.repositorySize);

// The known size is kept in the URL, as a hint for a reload until WebAdmin answers
export const sizeParam = (repositorySize: number | undefined): Record<string, string> =>
  repositorySize === undefined ? {} : { size: repositorySize.toString() };

export const pagingLabel = (t: TFunction, page: number, paging: RepositoryPaging): string =>
  paging.totalPages === undefined
    ? `${t("common.pageOf", { page, count: paging.total })}${paging.hasMore ? "+" : ""}`
    : t("common.page", { page, totalPages: paging.totalPages, total: paging.total });

// Without a known number of pages, there is no last page to go to
export const lastPageAction = (paging: RepositoryPaging, goToPage: (page: number) => void): (() => void) | undefined => {
  const { totalPages } = paging;
  return totalPages === undefined ? undefined : () => goToPage(totalPages);
};

/**
 * The page asked by the URL: a whole number from 1, else page 1 (`?page=abc`, `-1`, `0`), and
 * never one whose offset could not be written as a plain integer (`?page=99999999999999999999`).
 */
export const requestedPageOf = (value: string | null, limit: number): number => {
  const page = Math.floor(Number(value));
  return Number.isSafeInteger(page) && page >= 1 && Number.isSafeInteger((page - 1) * limit) ? page : 1;
};

/**
 * The page shown: the one of the URL, brought back to the last page once WebAdmin gave the size of
 * the repository (unknown with a filter). The URL is rewritten to it, as the Tasks list does.
 */
export const useRepositoryPage = (
  { limit, repositorySize, sizeConfirmed, filtered }:
  { limit: number; repositorySize?: number; sizeConfirmed: boolean; filtered: boolean },
): number => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get("page");
  const requested = requestedPageOf(raw, limit);
  const lastPage = repositorySize === undefined ? undefined : Math.max(1, Math.ceil(repositorySize / limit));
  const page = !filtered && sizeConfirmed && lastPage !== undefined ? Math.min(requested, lastPage) : requested;
  useEffect(() => {
    if (raw === null || raw === String(page)) return;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("page", String(page));
      return next;
    }, { replace: true });
  }, [raw, page, setSearchParams]);
  return page;
};
