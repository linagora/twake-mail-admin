import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));

vi.mock("@/lib/apiClient", () => ({
  apiClient: { get: http.get, post: http.post, put: http.put, patch: vi.fn(), delete: vi.fn() },
  getRaw: vi.fn(),
}));

import {
  addDelegatedUser,
  getDelegatedUsers,
  getUsers,
  listUsernames,
  reindexUserContactAutocomplete,
  reindexUserMailboxes,
} from "./api-client";

describe("delegated users", () => {
  beforeEach(() => {
    http.get.mockReset();
    http.put.mockReset();
  });

  it("asks for the details and reads both list shapes", async () => {
    http.get.mockResolvedValue([{ username: "alice@a.tld", sendAs: false }, "bob@a.tld"]);
    await expect(getDelegatedUsers("joe@a.tld")).resolves.toEqual([
      { username: "alice@a.tld", sendMode: "onBehalf" },
      { username: "bob@a.tld" },
    ]);
    expect(http.get).toHaveBeenCalledWith("/users/joe%40a.tld/authorizedUsers?details=true");
  });

  it("sends the sending mode only when given", async () => {
    await addDelegatedUser("joe@a.tld", "alice@a.tld");
    await addDelegatedUser("joe@a.tld", "alice@a.tld", "onBehalf");
    await addDelegatedUser("joe@a.tld", "alice@a.tld", "sendAs");
    expect(http.put.mock.calls.map(([url]) => url)).toEqual([
      "/users/joe%40a.tld/authorizedUsers/alice%40a.tld",
      "/users/joe%40a.tld/authorizedUsers/alice%40a.tld?sendAs=false",
      "/users/joe%40a.tld/authorizedUsers/alice%40a.tld?sendAs=true",
    ]);
  });
});

describe("user list", () => {
  beforeEach(() => {
    http.get.mockReset();
    http.get.mockResolvedValue([{ username: "bob@linagora.com" }]);
  });

  it("lists every user without parameters", async () => {
    await getUsers();
    expect(http.get).toHaveBeenCalledWith("/users");
  });

  it("passes the paging, search and domain parameters URL encoded", async () => {
    await getUsers({ limit: 51, anchor: "bob+1@linagora.com", query: "b&o", domain: "linagora.com" });
    expect(http.get).toHaveBeenCalledWith(
      "/users?limit=51&anchor=bob%2B1%40linagora.com&query=b%26o&domain=linagora.com"
    );
  });

  it("omits empty parameters", async () => {
    await getUsers({ limit: 51, anchor: undefined, query: "", domain: "" });
    expect(http.get).toHaveBeenCalledWith("/users?limit=51");
  });

  it("extracts the usernames", async () => {
    await expect(listUsernames()).resolves.toEqual(["bob@linagora.com"]);
  });
});

describe("user mailboxes reindexing", () => {
  beforeEach(() => {
    http.post.mockReset();
    http.post.mockResolvedValue({ taskId: "1" });
  });

  it("does not force by default: WebAdmin checks that the user exists", async () => {
    await reindexUserMailboxes("bob@linagora.com", { messagesPerSecond: "50" });
    expect(http.post).toHaveBeenCalledWith("/users/bob%40linagora.com/mailboxes?task=reIndex&messagesPerSecond=50");
  });

  it("sends force when asked, to reindex an unknown user", async () => {
    await reindexUserMailboxes("bob@linagora.com", { mode: "rebuildAll", force: true });
    expect(http.post).toHaveBeenCalledWith("/users/bob%40linagora.com/mailboxes?task=reIndex&mode=rebuildAll&force=");
  });
});

describe("contact autocomplete reindexing of a user", () => {
  beforeEach(() => {
    http.post.mockReset();
  });

  it("asks the side service to reindex the user, URL encoded, without a body", async () => {
    http.post.mockResolvedValue({ taskId: "task-1" });
    await expect(reindexUserContactAutocomplete("bob@linagora.com")).resolves.toEqual({ taskId: "task-1" });
    expect(http.post).toHaveBeenCalledWith("/users/bob%40linagora.com/contacts/autocomplete?task=reindex");
  });
});
