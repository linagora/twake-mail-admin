import { TeamAddressBook, TeamAddressBookProperties } from "../types";

// The id of a team address book: the last segment of its DAV link,
// "/addressbooks/507f1f77bcf86cd799439011/507f1f77bcf86cd799439011.json".
export function teamAddressBookId(addressBook: TeamAddressBook): string {
  const href = addressBook._links?.self?.href ?? "";
  return (href.split("/").pop() ?? "").replace(/\.json$/, "");
}

export function teamAddressBookName(addressBook: TeamAddressBook): string {
  return addressBook["dav:name"]?.trim() || teamAddressBookId(addressBook);
}

export interface TeamAddressBookForm {
  name: string;
  description: string;
}

export const EMPTY_FORM: TeamAddressBookForm = { name: "", description: "" };

export const formOf = (addressBook: TeamAddressBook): TeamAddressBookForm => ({
  name: addressBook["dav:name"] ?? "",
  description: addressBook["carddav:description"] ?? "",
});

// The creation body: never an id, which the server refuses; a blank description is left out.
export function creationPayload(form: TeamAddressBookForm): TeamAddressBookProperties {
  const description = form.description.trim();
  return {
    "dav:name": form.name.trim(),
    ...(description ? { "carddav:description": description } : {}),
  };
}

// The PATCH body: only the fields the operator changed, the others are left unchanged.
export function changedProperties(addressBook: TeamAddressBook, form: TeamAddressBookForm): Partial<TeamAddressBookProperties> {
  const before = formOf(addressBook);
  const name = form.name.trim();
  const description = form.description.trim();
  return {
    ...(name !== before.name.trim() ? { "dav:name": name } : {}),
    ...(description !== before.description.trim() ? { "carddav:description": description } : {}),
  };
}

// "example.com-Partners.vcf" rather than the technical id: the export is named as the book is shown.
export const exportFileName = (domain: string, addressBook: TeamAddressBook): string =>
  `${domain}-${teamAddressBookName(addressBook)}`;

// A vCard file holding no contact: the server would refuse it and start no task.
export const holdsNoContact = (vcards: string): boolean => !/^BEGIN:VCARD/im.test(vcards);
