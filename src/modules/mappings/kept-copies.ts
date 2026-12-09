import { FlatMapping } from "./types";

// A forward of an address to itself is how a copy is kept in its mailbox while it is forwarded
export const isKeptCopy = (mapping: FlatMapping) => mapping.type === "Forward" && mapping.source === mapping.destination;

const sameMapping = (a: FlatMapping) => (b: FlatMapping) =>
  a.source === b.source && a.type === b.type && a.destination === b.destination;

const isRealForwardOf = (source: string) => (mapping: FlatMapping) =>
  mapping.type === "Forward" && mapping.source === source && !isKeptCopy(mapping);

const isAmong = (mappings: FlatMapping[]) => (mapping: FlatMapping) => mappings.some(sameMapping(mapping));

// Whether removing `removed` takes away every real forward of the source of `keptCopy`
const isOrphanedBy = (all: FlatMapping[], removed: FlatMapping[]) => (keptCopy: FlatMapping) => {
  const realForwards = all.filter(isRealForwardOf(keptCopy.source));
  return realForwards.length > 0 && realForwards.every(isAmong(removed));
};

/**
 * The kept copies that removing `removed` leaves without any real forward, and that are not removed already:
 * once a source forwards nowhere else, its copy is to be removed too, so that it gets plain delivery again,
 * as on the user page (#464).
 */
export const orphanedKeptCopies = (all: FlatMapping[], removed: FlatMapping[]): FlatMapping[] =>
  all
    .filter(isKeptCopy)
    .filter((keptCopy) => !isAmong(removed)(keptCopy))
    .filter(isOrphanedBy(all, removed));
