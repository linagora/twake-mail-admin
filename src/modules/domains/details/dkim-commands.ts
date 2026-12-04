import { DkimConfigurationRequest, DkimDnsRecord } from "../types";

// The values of the "Configure DKIM" dialog, their checks, and the request and command preview built from them.

/** DNS labels separated by dots, as tmail-backend accepts them. */
const SELECTOR = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/;

/** Longest DNS name: `<selector>._domainkey.<domain>` must fit in it. */
export const MAX_DNS_NAME_LENGTH = 253;

/** Longest string of a TXT record: a longer value is split into several quoted strings. */
export const MAX_TXT_STRING_LENGTH = 255;

export const DEFAULT_SELECTOR = "s1";

export const OPENSSL_COMMAND = "openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out dkim.pem";

export type KeySource = "generate" | "provide";

export interface DkimValues {
  selector: string;
  keySource: KeySource;
  privateKey: string;
}

export type SelectorProblem = "invalid" | "tooLong";

/** Where a DKIM record is published: under the selector, in the domain's zone. */
export interface DkimRecordLocation {
  selector: string;
  domain: string;
}

export const dnsRecordName = ({ selector, domain }: DkimRecordLocation): string => `${selector}._domainkey.${domain}`;

export const selectorProblem = ({ selector, domain }: DkimRecordLocation): SelectorProblem | null => {
  const trimmed = selector.trim();
  if (!SELECTOR.test(trimmed)) return "invalid";
  if (dnsRecordName({ selector: trimmed, domain }).length > MAX_DNS_NAME_LENGTH) return "tooLong";
  return null;
};

/**
 * A selector to rotate to, other than the current one: its trailing number incremented
 * ("s1" → "s2", "dkim2025" → "dkim2026"), or "2" appended when it has none.
 */
export const nextSelector = (current: string): string => {
  const match = /^(.*?)(\d+)$/.exec(current);
  if (!match) return `${current}2`;
  const [, prefix, digits] = match;
  return `${prefix}${(BigInt(digits) + 1n).toString().padStart(digits.length, "0")}`;
};

export const toDkimRequest = (values: DkimValues): DkimConfigurationRequest => ({
  selector: values.selector.trim(),
  ...(values.keySource === "provide" ? { privateKey: values.privateKey } : {}),
});

const MASKED_KEY = "***";

/** The request as a curl command, the private key masked: it must not be shown back nor end in a screenshot. */
export const storeDkimCommand = (domain: string, request: DkimConfigurationRequest): string => {
  const body = request.privateKey === undefined ? request : { ...request, privateKey: MASKED_KEY };
  return `curl -XPUT /domains/${domain}/dkim -H "Content-Type: application/json" -d '${JSON.stringify(body)}'`;
};

export const deleteDkimCommand = (domain: string): string => `curl -XDELETE /domains/${domain}/dkim`;

/** The record value as quoted TXT strings of at most 255 characters. */
const quotedStrings = ({ value }: DkimDnsRecord): string[] =>
  Array.from(
    { length: Math.ceil(value.length / MAX_TXT_STRING_LENGTH) },
    (_, index) => `"${value.slice(index * MAX_TXT_STRING_LENGTH, (index + 1) * MAX_TXT_STRING_LENGTH)}"`,
  );

/**
 * The record as a zone file line, relative to the domain's zone: a value longer than a TXT string
 * holds is split into several quoted strings, which resolvers join back.
 */
export const zoneFileLine = (record: DkimDnsRecord, domain: string): string => {
  const suffix = `.${domain}`;
  const name = record.name.endsWith(suffix) ? record.name.slice(0, -suffix.length) : `${record.name}.`;
  return `${name} IN ${record.type} ( ${quotedStrings(record).join(" ")} )`;
};
