import { ReactNode, useId, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import { DkimConfiguration, DkimConfigurationRequest, updateDomainDkim } from "../api-client";
import {
  KeySizeProblem,
  MAX_DKIM_KEY_BITS,
  MIN_DKIM_KEY_BITS,
  SelectorProblem,
  keySizeProblem,
  nextSelector,
  rsaKeyBits,
  selectorProblem,
} from "../dkim-key";

interface Props {
  domain: string;
  current: DkimConfiguration | null;
  onClose: () => void;
  onSaved: () => void;
}

type KeySource = "generate" | "provide";

const OPENSSL_COMMAND = "openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out dkim.pem";
const DEFAULT_SELECTOR = "s1";

const curlCommand = (domain: string, request: DkimConfigurationRequest) =>
  `curl -XPUT /domains/${domain}/dkim -d '${JSON.stringify(request.privateKey ? { ...request, privateKey: "***" } : request)}'`;

/**
 * Stores (or replaces, to rotate) the DKIM configuration of a domain. Mounted only while open:
 * the typed private key does not outlive it.
 */
export default function DomainDkimDialog({ domain, current, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [selector, setSelector] = useState(current ? nextSelector(current.selector) : DEFAULT_SELECTOR);
  const [keySource, setKeySource] = useState<KeySource>("generate");
  const [privateKey, setPrivateKey] = useState("");

  const trimmedSelector = selector.trim();
  const ownKey = keySource === "provide";
  const selectorIssue = trimmedSelector ? selectorProblem(trimmedSelector, domain) : null;
  const keyIssue = ownKey ? keySizeProblem(rsaKeyBits(privateKey)) : null;
  const request: DkimConfigurationRequest = ownKey ? { selector: trimmedSelector, privateKey } : { selector: trimmedSelector };

  const handleSubmit = async () => {
    await updateDomainDkim(domain, request);
    onSaved();
  };

  return (
    <FormDialog
      open
      onClose={onClose}
      title={t(current ? "domains.dkim.rotateTitle" : "domains.dkim.configureTitle", { domain })}
      submitLabel={t("common.confirm")}
      submitDisabled={!trimmedSelector || !!selectorIssue || (ownKey && !privateKey.trim()) || !!keyIssue}
      onSubmit={handleSubmit}
      className="max-w-lg"
    >
      {current && <RotationWarning selector={current.selector} />}
      <SelectorField id={`${id}-selector`} value={selector} onChange={setSelector} problem={selectorIssue} domain={domain} />
      <KeySourceChoice name={`${id}-source`} value={keySource} onChange={setKeySource} />
      {ownKey && <PrivateKeyField id={`${id}-key`} value={privateKey} onChange={setPrivateKey} problem={keyIssue} />}
      <ImmediateUseWarning ownKey={ownKey} />
      <p className="text-xs text-gray-500">{t("domains.dkim.cacheNote")}</p>
      <pre className="text-xs bg-gray-100 rounded-md p-2 whitespace-pre-wrap break-all font-mono">{curlCommand(domain, request)}</pre>
    </FormDialog>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 items-start rounded-md border border-amber-200 bg-amber-50 text-amber-900 p-2 text-sm">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

function RotationWarning({ selector }: { selector: string }) {
  const { t } = useTranslation();
  return <Warning>{t("domains.dkim.rotateWarning", { selector })}</Warning>;
}

function ImmediateUseWarning({ ownKey }: { ownKey: boolean }) {
  const { t } = useTranslation();
  return <Warning>{t(ownKey ? "domains.dkim.immediateUseOwnKey" : "domains.dkim.immediateUseGenerated")}</Warning>;
}

interface SelectorFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  problem: SelectorProblem | null;
  domain: string;
}

function SelectorField({ id, value, onChange, problem, domain }: SelectorFieldProps) {
  const { t } = useTranslation();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{t("domains.dkim.selector")}</label>
      <input
        id={id}
        type="text"
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!problem}
        aria-describedby={problem ? errorId : undefined}
        className={`${FIELD_CLASS} font-mono`}
      />
      {problem
        ? <p id={errorId} role="alert" className="mt-1 text-xs text-red-600">{t(`domains.dkim.selectorProblem.${problem}`)}</p>
        : <p className="mt-1 text-xs text-gray-500 font-mono break-all">{`${value.trim() || "…"}._domainkey.${domain}`}</p>}
    </div>
  );
}

interface KeySourceChoiceProps {
  name: string;
  value: KeySource;
  onChange: (value: KeySource) => void;
}

function KeySourceChoice({ name, value, onChange }: KeySourceChoiceProps) {
  const { t } = useTranslation();
  const options: KeySource[] = ["generate", "provide"];
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{t("domains.dkim.keySource")}</legend>
      {options.map((option) => (
        <label key={option} className="flex items-center gap-2 text-sm">
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
          {t(`domains.dkim.keySourceOption.${option}`)}
        </label>
      ))}
    </fieldset>
  );
}

interface PrivateKeyFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  problem: KeySizeProblem | null;
}

function PrivateKeyField({ id, value, onChange, problem }: PrivateKeyFieldProps) {
  const { t } = useTranslation();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const bounds = { min: MIN_DKIM_KEY_BITS, max: MAX_DKIM_KEY_BITS };
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{t("domains.dkim.privateKey")}</label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={6}
        spellCheck={false}
        autoComplete="off"
        placeholder="-----BEGIN PRIVATE KEY-----"
        aria-invalid={!!problem}
        aria-describedby={problem ? `${errorId} ${hintId}` : hintId}
        className={`${FIELD_CLASS} font-mono text-xs`}
      />
      {problem && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-red-600">
          {t(`domains.dkim.keySizeProblem.${problem}`, { bits: rsaKeyBits(value), ...bounds })}
        </p>
      )}
      <div id={hintId} className="mt-1 text-xs text-gray-500 space-y-1">
        <p>{t("domains.dkim.privateKeyHint", bounds)}</p>
        <code className="block font-mono break-all select-text">{OPENSSL_COMMAND}</code>
      </div>
    </div>
  );
}
