import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));

vi.mock("@/lib/apiClient", () => ({
  apiClient: { get: http.get, post: http.post, delete: http.delete },
  getRaw: vi.fn(),
}));

import {
  deleteAllUnsentMails,
  deleteUnsentMail,
  getUnsentMailIds,
  isUnsentMailGone,
  purgeUnsentMails,
  resendAllUnsentMails,
} from "./api-client";

describe("unsent mails bulk routes", () => {
  beforeEach(() => {
    http.get.mockReset().mockResolvedValue([]);
    http.post.mockReset().mockResolvedValue({ taskId: "task-1" });
    http.delete.mockReset().mockResolvedValue(undefined);
  });

  it("never deletes a selection with DELETE, which refuses filters", async () => {
    await deleteAllUnsentMails({ sender: "a@b.com", recipient: "c@d.com", limit: 10 });
    expect(http.delete).not.toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledWith(
      "/unsentMails?action=delete&sender=a%40b.com&recipient=c%40d.com&limit=10"
    );
  });

  it("succeeds deleting a mail that is already gone (idempotent 204)", async () => {
    await expect(deleteUnsentMail("gone")).resolves.toBeUndefined();
    expect(http.delete).toHaveBeenCalledWith("/unsentMails/gone");
  });

  it("plans a deletion task on the route the resend task already uses", async () => {
    await deleteAllUnsentMails();
    expect(http.post).toHaveBeenCalledWith("/unsentMails?action=delete");
  });

  it("carries the page filters over to the deletion task", async () => {
    await deleteAllUnsentMails({ sender: "a@b.com", recipient: "c@d.com" });
    expect(http.post).toHaveBeenCalledWith(
      "/unsentMails?action=delete&sender=a%40b.com&recipient=c%40d.com"
    );
  });

  it("selects the mails to resend the very same way", async () => {
    await resendAllUnsentMails({ sender: "a@b.com" });
    expect(http.post).toHaveBeenCalledWith(
      "/unsentMails?action=resend&sender=a%40b.com"
    );
  });

  it("omits the empty criteria rather than filtering on a blank address", async () => {
    await deleteAllUnsentMails({ sender: undefined, recipient: "" });
    expect(http.post).toHaveBeenCalledWith("/unsentMails?action=delete");
  });

  it("lists without a query string when nothing is selected", async () => {
    await getUnsentMailIds();
    expect(http.get).toHaveBeenCalledWith("/unsentMails");
  });
});

describe("unsent mails purge", () => {
  beforeEach(() => {
    http.post.mockReset().mockResolvedValue({ taskId: "task-1" });
  });

  it("leaves the retention to the server default when none is given", async () => {
    await purgeUnsentMails();
    expect(http.post).toHaveBeenCalledWith("/unsentMails?action=purge");
  });

  it("leaves a blank retention to the server default", async () => {
    await purgeUnsentMails("  ");
    expect(http.post).toHaveBeenCalledWith("/unsentMails?action=purge");
  });

  it("sends the typed retention, and nothing else", async () => {
    await purgeUnsentMails(" 15d ");
    expect(http.post).toHaveBeenCalledWith("/unsentMails?action=purge&olderThan=15d");
  });
});

describe("unsent mail gone", () => {
  it("recognizes the 404 the resend of a missing mail answers", () => {
    expect(isUnsentMailGone({ response: { status: 404 } })).toBe(true);
  });

  it("does not take other failures for a missing mail", () => {
    expect(isUnsentMailGone({ response: { status: 400 } })).toBe(false);
    expect(isUnsentMailGone(new Error("network"))).toBe(false);
    expect(isUnsentMailGone(undefined)).toBe(false);
  });
});
