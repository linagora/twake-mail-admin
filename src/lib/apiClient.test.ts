import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./apiClient";
import { deleteUserAddressBook, exportUserAddressBook } from "@/modules/users/api-client";

const adapter = vi.fn(async (config) => ({ data: "", status: 204, statusText: "", headers: {}, config }));

describe("requests naming a dot segment", () => {
  afterEach(() => adapter.mockClear());
  apiClient.defaults.adapter = adapter;

  it("does not delete the user in place of an address book named ..", async () => {
    await expect(deleteUserAddressBook("bob@a.tld", "..")).rejects.toThrow("Request not sent");
    await expect(exportUserAddressBook("bob@a.tld", ".")).rejects.toThrow("Request not sent");
    expect(adapter).not.toHaveBeenCalled();
  });

  it("sends the others", async () => {
    await deleteUserAddressBook("bob@a.tld", "contacts");
    expect(adapter.mock.calls[0][0].url).toBe("/users/bob%40a.tld/addressbooks/contacts");
  });
});
