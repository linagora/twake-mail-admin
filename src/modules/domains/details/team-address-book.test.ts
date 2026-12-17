import { describe, expect, it } from "vitest";
import { changedProperties, creationPayload, exportFileName, holdsNoContact, teamAddressBookId, teamAddressBookName } from "./team-address-book";

const book = {
  _links: { self: { href: "/addressbooks/507f1f77/507f1f77.json" } },
  "dav:name": "Partners",
  "carddav:description": "Partner contacts",
};

describe("team address book", () => {
  it("reads its id from the last segment of its DAV link", () => {
    expect(teamAddressBookId(book)).toBe("507f1f77");
  });

  it("is named by its id when it has no name", () => {
    expect(teamAddressBookName({ ...book, "dav:name": " " })).toBe("507f1f77");
  });

  it("creates with a trimmed name, never an id, and leaves a blank description out", () => {
    expect(creationPayload({ name: " Partners ", description: " " })).toEqual({ "dav:name": "Partners" });
    expect(creationPayload({ name: "Partners", description: "Partner contacts" }))
      .toEqual({ "dav:name": "Partners", "carddav:description": "Partner contacts" });
  });

  it("updates only the changed fields", () => {
    expect(changedProperties(book, { name: "Partners", description: "Partner contacts" })).toEqual({});
    expect(changedProperties(book, { name: "Customers ", description: "Partner contacts" })).toEqual({ "dav:name": "Customers" });
    expect(changedProperties(book, { name: "Partners", description: "" })).toEqual({ "carddav:description": "" });
  });

  it("names its export after the domain and its name", () => {
    expect(exportFileName("example.com", book)).toBe("example.com-Partners");
  });

  it("tells a file holding no vCard", () => {
    expect(holdsNoContact("")).toBe(true);
    expect(holdsNoContact("BEGIN:VCARD\nVERSION:4.0\nEND:VCARD")).toBe(false);
  });
});
