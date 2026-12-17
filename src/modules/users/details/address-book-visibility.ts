import { UserAddressBook } from "../types";

// The public right that publishes an address book; "" makes it private again.
export const PUBLIC_READ = "{DAV:}read";

const PUBLIC_PRIVILEGES = ["{DAV:}read", "{DAV:}write", "{DAV:}all"];

// esn-sabre grants the public right to `{DAV:}authenticated` in the ACL of a published address book.
export function isPublicAddressBook(addressBook: UserAddressBook): boolean {
  return (addressBook.acl ?? []).some(
    (a) => a.principal === "{DAV:}authenticated" && PUBLIC_PRIVILEGES.includes(a.privilege)
  );
}
