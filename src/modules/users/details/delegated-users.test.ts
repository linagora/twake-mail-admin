import { describe, expect, it } from "vitest";
import { findDelegatedUser, isOtherDomain, isRestrictedOnBehalf, supportsSendMode, toDelegatedUsers } from "./delegated-users";

describe("delegated users", () => {
  it("reads the detailed list of a recent server", () => {
    expect(toDelegatedUsers([{ username: "alice@a.tld", sendAs: true }, { username: "bob@a.tld", sendAs: false }])).toEqual([
      { username: "alice@a.tld", sendMode: "sendAs" },
      { username: "bob@a.tld", sendMode: "onBehalf" },
    ]);
  });

  it("reads the bare addresses of an older server, without sending mode", () => {
    expect(toDelegatedUsers(["alice@a.tld"])).toEqual([{ username: "alice@a.tld" }]);
  });

  it("knows the sending mode is supported only when every entry carries it", () => {
    expect(supportsSendMode(toDelegatedUsers([{ username: "alice@a.tld", sendAs: true }]))).toBe(true);
    expect(supportsSendMode(toDelegatedUsers(["alice@a.tld"]))).toBe(false);
    expect(supportsSendMode([])).toBe(true);
  });

  it("finds a delegated user whatever the case and surrounding spaces", () => {
    const delegated = toDelegatedUsers([{ username: "alice@a.tld", sendAs: false }]);
    expect(findDelegatedUser(delegated, " Alice@A.tld ")?.sendMode).toBe("onBehalf");
    expect(findDelegatedUser(delegated, " ")).toBeUndefined();
  });

  it("tells a restriction to sending on behalf only when the server lists it", () => {
    expect(isRestrictedOnBehalf(toDelegatedUsers([{ username: "alice@a.tld", sendAs: false }]), " Alice@A.tld")).toBe(true);
    expect(isRestrictedOnBehalf(toDelegatedUsers([{ username: "alice@a.tld", sendAs: true }]), "alice@a.tld")).toBe(false);
    expect(isRestrictedOnBehalf(toDelegatedUsers(["alice@a.tld"]), "alice@a.tld")).toBe(false);
    expect(isRestrictedOnBehalf([], "alice@a.tld")).toBe(false);
  });

  it("tells a delegated user of another domain", () => {
    expect(isOtherDomain("bob@a.tld", "alice@b.tld")).toBe(true);
    expect(isOtherDomain("bob@a.tld", "Alice@A.tld")).toBe(false);
    expect(isOtherDomain("bob@a.tld", "alice")).toBe(false);
  });

  it.each(["a@b@c", "alice@", "al ice@b.tld"])("does not tell %s, which is no user name, of another domain", (typed) => {
    expect(isOtherDomain("bob@a.tld", typed)).toBe(false);
  });
});
