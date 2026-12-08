import { describe, expect, it } from "vitest";
import { deletedMessageLabel, isMessageGone, isReadUnsupported, summarizeMime } from "./deleted-message-content";
import { DeletedMessage } from "../types";

const notFound = (message: string) => ({ response: { status: 404, data: { message } } });

describe("summarizeMime", () => {
  it("reads From, To, Subject and Date from the headers only", () => {
    const raw = [
      "Received: from mx",
      "From: Bob <bob@example.com>",
      "To: alice@example.com",
      "Subject: Hello",
      "Date: Thu, 1 Jan 2026 10:00:00 +0000",
      "",
      "From: not a header",
    ].join("\r\n");

    expect(summarizeMime(raw)).toEqual({
      from: "Bob <bob@example.com>",
      to: "alice@example.com",
      subject: "Hello",
      date: "Thu, 1 Jan 2026 10:00:00 +0000",
    });
  });

  it("unfolds a header continued on the next lines, whatever the case of its name", () => {
    const raw = "SUBJECT: a long\n\tsubject\n  line\nto: a@example.com,\n b@example.com\n\nbody";

    expect(summarizeMime(raw)).toEqual({ subject: "a long subject line", to: "a@example.com, b@example.com" });
  });

  it("keeps the first occurrence of a header", () => {
    expect(summarizeMime("Subject: first\nSubject: second\n\n")).toEqual({ subject: "first" });
  });

  it("finds nothing in a text that has no header", () => {
    expect(summarizeMime("just some text")).toEqual({});
  });
});

describe("deletedMessageLabel", () => {
  const msg = { messageId: "id-1", subject: "Hello", sender: "bob@example.com" } as DeletedMessage;

  it("prefers the subject, then the sender, then the id", () => {
    expect(deletedMessageLabel(msg)).toBe("Hello");
    expect(deletedMessageLabel({ ...msg, subject: "" })).toBe("bob@example.com");
    expect(deletedMessageLabel({ ...msg, subject: "", sender: "" })).toBe("id-1");
  });
});

describe("read errors", () => {
  it("tells a server without the route apart from a message no longer in the vault", () => {
    const missingRoute = notFound("GET /deletedMessages/users/alice%40example.com/messages/id-1 can not be found");
    const gone = notFound("Deleted message id-1 not found");

    expect(isReadUnsupported(missingRoute)).toBe(true);
    expect(isMessageGone(missingRoute)).toBe(false);
    expect(isReadUnsupported(gone)).toBe(false);
    expect(isMessageGone(gone)).toBe(true);
  });

  it("treats a 405 as a server without the route", () => {
    expect(isReadUnsupported({ response: { status: 405 } })).toBe(true);
  });

  it("treats a 400 as neither", () => {
    const badRequest = { response: { status: 400, data: { message: "Invalid messageId" } } };

    expect(isReadUnsupported(badRequest)).toBe(false);
    expect(isMessageGone(badRequest)).toBe(false);
  });
});
