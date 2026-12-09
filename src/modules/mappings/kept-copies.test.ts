import { describe, expect, it } from "vitest";
import { orphanedKeptCopies } from "./kept-copies";
import { FlatMapping } from "./types";

const forward = (source: string, destination: string): FlatMapping => ({ source, type: "Forward", destination });

const DAVID_COPY = forward("david@example.com", "david@example.com");
const DAVID_TO_EMMA = forward("david@example.com", "emma@example.com");
const DAVID_TO_FRED = forward("david@example.com", "fred@example.com");

describe("orphanedKeptCopies", () => {
  it("names the kept copy of a source whose last forward is removed", () => {
    expect(orphanedKeptCopies([DAVID_COPY, DAVID_TO_EMMA], [DAVID_TO_EMMA])).toEqual([DAVID_COPY]);
  });

  it("keeps the copy while the source still forwards elsewhere", () => {
    expect(orphanedKeptCopies([DAVID_COPY, DAVID_TO_EMMA, DAVID_TO_FRED], [DAVID_TO_EMMA])).toEqual([]);
  });

  it("names the copy once every forward of the source is removed", () => {
    expect(orphanedKeptCopies([DAVID_COPY, DAVID_TO_EMMA, DAVID_TO_FRED], [DAVID_TO_EMMA, DAVID_TO_FRED])).toEqual([DAVID_COPY]);
  });

  it("does not name a copy removed already", () => {
    expect(orphanedKeptCopies([DAVID_COPY, DAVID_TO_EMMA], [DAVID_TO_EMMA, DAVID_COPY])).toEqual([]);
  });

  it("ignores the copy of another source and other types of mapping", () => {
    const alias: FlatMapping = { source: "david@example.com", type: "Alias", destination: "emma@example.com" };
    const bobCopy = forward("bob@example.com", "bob@example.com");
    const bobToEmma = forward("bob@example.com", "emma@example.com");
    expect(orphanedKeptCopies([DAVID_COPY, DAVID_TO_EMMA, bobCopy, bobToEmma, alias], [alias, bobToEmma])).toEqual([bobCopy]);
  });

  it("leaves alone a copy without any forward, which is not the console's doing", () => {
    expect(orphanedKeptCopies([DAVID_COPY], [])).toEqual([]);
  });
});
