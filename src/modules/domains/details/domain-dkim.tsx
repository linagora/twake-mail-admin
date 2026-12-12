import { useCallback, useEffect, useId, useState } from "react";
import { Copy, KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import ErrorDisplayer from "@/components/custom/error-displayer";
import UnavailableFeature from "@/components/custom/unavailable-feature";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import { isMissingRoute } from "@/lib/missing-route";
import { markFeatureUnavailable, useFeatureUnavailable } from "@/lib/unavailable-features";
import { Button } from "@/components/ui/button";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import { deleteDomainDkim, getDomainDkim, storeDomainDkim } from "../api-client";
import { DkimConfiguration } from "../types";
import { KeySizeProblem, MAX_DKIM_KEY_BITS, MIN_DKIM_KEY_BITS, keySizeProblem, rsaKeyBits } from "../dkim-key";
import {
  DEFAULT_SELECTOR,
  DkimValues,
  MAX_DNS_NAME_LENGTH,
  MAX_TXT_STRING_LENGTH,
  OPENSSL_COMMAND,
  SelectorProblem,
  deleteDkimCommand,
  dnsRecordName,
  nextSelector,
  selectorProblem,
  storeDkimCommand,
  toDkimRequest,
  zoneFileLine,
} from "./dkim-commands";

interface Props {
  domain: string;
  defaultOpen?: boolean;
}

export const DKIM_DOC_URL =
  "https://github.com/linagora/tmail-backend/blob/master/docs/modules/ROOT/pages/tmail-backend/webadmin.adoc#domain-dkim";

const NOTE_CLASS = "rounded-md border border-orange-200 bg-orange-50 p-2 text-sm text-orange-900";

/**
 * The DKIM configuration of a domain: the DNS record to publish for it, and the dialogs to
 * configure, rotate and delete it. Its private key is write-only: never shown nor kept.
 */
export default function DomainDkim({ domain, defaultOpen }: Props) {
  const canView = useIsAllowed("GET", "/domains/{domain}/dkim");
  return canView ? <DkimSection domain={domain} defaultOpen={defaultOpen ?? false} /> : null;
}

interface DkimState {
  loading: boolean;
  error: unknown;
  // undefined until loaded, null when the domain has none
  configuration: DkimConfiguration | null | undefined;
}

function useDkimConfiguration(domain: string, wanted: boolean) {
  const [state, setState] = useState<DkimState>({ loading: false, error: null, configuration: undefined });

  const refresh = useCallback(async () => {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    try {
      const configuration = await getDomainDkim(domain);
      setState({ loading: false, error: null, configuration });
    } catch (err) {
      const missingRoute = isMissingRoute(err);
      if (missingRoute) markFeatureUnavailable("dkim");
      setState((previous) => ({ ...previous, loading: false, error: missingRoute ? null : err }));
    }
  }, [domain]);

  const forget = () => setState({ loading: false, error: null, configuration: null });

  // refresh reports its own failure in the state
  useEffect(() => {
    if (wanted) void refresh();
  }, [wanted, refresh]);

  return { state, refresh, forget };
}

function DkimSection({ domain, defaultOpen }: { domain: string; defaultOpen: boolean }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [open, setOpen, openContentId] = useSectionOpen("dkim", defaultOpen);
  const unavailable = useFeatureUnavailable("dkim");
  const { state, refresh, forget } = useDkimConfiguration(domain, open && !unavailable);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleStored = async () => {
    await refresh();
    toast({ title: t("domains.dkim.stored"), description: t("domains.dkim.storedHint") });
  };

  return (
    <div className="mt-6">
      <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
        {t("domains.dkim.title")}
      </SectionToggle>

      {open && unavailable && (
        <div id={openContentId}>
          <UnavailableFeature
            title={t("domains.dkim.unavailableTitle")}
            text={t("domains.dkim.unavailableText")}
            docUrl={DKIM_DOC_URL}
          />
        </div>
      )}

      {open && !unavailable && (
        <div id={openContentId} className="mt-2 space-y-3">
          <DkimContent domain={domain} state={state} onConfigure={() => setDialogOpen(true)} onDeleted={forget} />
        </div>
      )}

      {/* Mounted only while open: the private key typed is dropped with the dialog */}
      {dialogOpen && (
        <ConfigureDkimDialog
          domain={domain}
          current={state.configuration ?? null}
          onClose={() => setDialogOpen(false)}
          onStored={handleStored}
        />
      )}
    </div>
  );
}

interface ContentProps {
  domain: string;
  state: DkimState;
  onConfigure: () => void;
  onDeleted: () => void;
}

function DkimContent({ domain, state: { loading, error, configuration }, onConfigure, onDeleted }: ContentProps) {
  if (loading) return <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />;
  if (error) {
    return (
      <div className="text-red-500 text-sm">
        <ErrorDisplayer error={error} />
      </div>
    );
  }
  if (configuration === undefined) return null;
  return <DkimLoaded domain={domain} configuration={configuration} onConfigure={onConfigure} onDeleted={onDeleted} />;
}

interface LoadedProps {
  domain: string;
  configuration: DkimConfiguration | null;
  onConfigure: () => void;
  onDeleted: () => void;
}

function DkimLoaded({ domain, configuration, onConfigure, onDeleted }: LoadedProps) {
  const { t } = useTranslation();

  return (
    <>
      {configuration ? (
        <>
          <DkimRecord domain={domain} configuration={configuration} />
          <DkimActions domain={domain} onRotate={onConfigure} onDeleted={onDeleted} />
        </>
      ) : (
        <DkimEmptyState onConfigure={onConfigure} />
      )}
      <p className="text-xs text-gray-500">{t("domains.dkim.privateKeyNeverShown")}</p>
    </>
  );
}

function DkimEmptyState({ onConfigure }: { onConfigure: () => void }) {
  const { t } = useTranslation();
  const canStore = useIsAllowed("PUT", "/domains/{domain}/dkim");

  return (
    <div className="p-4 bg-gray-50 rounded-2 space-y-3 text-sm">
      <p>{t("domains.dkim.empty")}</p>
      {canStore && (
        <Button size="sm" className="rounded-sm" onClick={onConfigure}>
          <KeyRound className="w-4 h-4 mr-1" aria-hidden="true" />
          {t("domains.dkim.configure")}
        </Button>
      )}
    </div>
  );
}

interface ActionsProps {
  domain: string;
  onRotate: () => void;
  onDeleted: () => void;
}

function DkimActions({ domain, onRotate, onDeleted }: ActionsProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canStore = useIsAllowed("PUT", "/domains/{domain}/dkim");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}/dkim");

  if (!canStore && !canDelete) return null;

  // The confirm dialog shows a failed delete and never rejects
  const handleDelete = () => {
    void confirm({
      header: t("domains.dkim.deleteTitle", { domain }),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: (
        <div className="space-y-2">
          <p>{t("domains.dkim.deleteConfirm", { domain })}</p>
          <CommandPreview command={deleteDkimCommand(domain)} />
        </div>
      ),
      action: async () => {
        await deleteDomainDkim(domain);
        onDeleted();
        toast({ title: t("domains.dkim.deleted", { domain }) });
      },
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      {canStore && (
        <Button size="sm" className="rounded-sm" onClick={onRotate}>
          <RefreshCw className="w-4 h-4 mr-1" aria-hidden="true" />
          {t("domains.dkim.rotate")}
        </Button>
      )}
      {canDelete && (
        <Button size="sm" variant="destructive" className="rounded-sm" onClick={handleDelete}>
          <Trash2 className="w-4 h-4 mr-1" aria-hidden="true" />
          {t("domains.dkim.delete")}
        </Button>
      )}
    </div>
  );
}

function CommandPreview({ command }: { command: string }) {
  const { t } = useTranslation();
  return (
    <p className="break-words text-sm">
      <span className="font-medium">{t("confirmTask.commandLabel")}</span>{" "}
      <code className="font-mono text-xs break-all">{command}</code>
    </p>
  );
}

function DkimRecord({ domain, configuration }: { domain: string; configuration: DkimConfiguration }) {
  const { t } = useTranslation();
  const { selector, publicKey, dnsRecord } = configuration;
  const split = dnsRecord.value.length > MAX_TXT_STRING_LENGTH;

  return (
    <div className="p-4 bg-gray-50 rounded-2 space-y-3 text-sm">
      <p>{t("domains.dkim.publishHint")}</p>
      <dl className="space-y-2">
        <CopyableFact label={t("domains.dkim.selector")} value={selector} />
        <CopyableFact label={t("domains.dkim.recordName")} value={dnsRecord.name} />
        <CopyableFact label={t("domains.dkim.recordType")} value={dnsRecord.type} />
        <CopyableFact label={t("domains.dkim.recordValue")} value={dnsRecord.value} block />
      </dl>
      {split && (
        <div className="space-y-2">
          <p className="text-gray-600">{t("domains.dkim.splitHint", { max: MAX_TXT_STRING_LENGTH })}</p>
          <dl>
            <CopyableFact label={t("domains.dkim.zoneFileLine")} value={zoneFileLine(dnsRecord, domain)} block />
          </dl>
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-medium">{t("domains.dkim.publicKey")}</summary>
        <dl className="mt-2">
          <CopyableFact label={t("domains.dkim.publicKey")} value={publicKey} block />
        </dl>
      </details>
    </div>
  );
}

function CopyableFact({ label, value, block }: { label: string; value: string; block?: boolean }) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const copy = () => {
    navigator.clipboard?.writeText(value)
      .then(() => toast({ title: t("common.copied") }))
      .catch(() => { /* the value stays selectable */ });
  };

  const copyButton = (
    <button
      type="button"
      onClick={copy}
      className="shrink-0 p-1 rounded-md hover:bg-gray-200"
      title={t("domains.dkim.copy", { item: label })}
      aria-label={t("domains.dkim.copy", { item: label })}
    >
      <Copy className="w-3 h-3" aria-hidden="true" />
    </button>
  );

  return (
    <div className={block ? "space-y-1" : "flex flex-wrap items-center gap-x-2"}>
      <dt className="font-medium flex items-center gap-1">
        {label}
        {block && copyButton}
      </dt>
      {block ? (
        // Wraps anywhere: a 2048-bit key must not widen the page on a phone
        <dd className="font-mono text-xs break-all whitespace-pre-wrap select-text p-2 bg-white border rounded-md">{value}</dd>
      ) : (
        <dd className="flex min-w-0 items-center gap-1">
          <code className="font-mono text-xs break-all select-text">{value}</code>
          {copyButton}
        </dd>
      )}
    </div>
  );
}

interface DialogProps {
  domain: string;
  current: DkimConfiguration | null;
  onClose: () => void;
  onStored: () => Promise<unknown>;
}

function ConfigureDkimDialog({ domain, current, onClose, onStored }: DialogProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [values, setValues] = useState<DkimValues>({
    // Rotating to a new selector lets the old record verify the emails still in transit
    selector: current ? nextSelector(current.selector) : DEFAULT_SELECTOR,
    keySource: "generate",
    privateKey: "",
  });
  const request = toDkimRequest(values);
  const problem = selectorProblem({ selector: values.selector, domain });
  const keyMissing = values.keySource === "provide" && !values.privateKey.trim();
  const keyProblem = values.keySource === "provide" ? keySizeProblem(rsaKeyBits(values.privateKey)) : null;
  const labels = current
    ? { title: t("domains.dkim.rotateTitle", { domain }), submit: t("domains.dkim.rotate") }
    : { title: t("domains.dkim.configureTitle", { domain }), submit: t("domains.dkim.configure") };

  const update = (patch: Partial<DkimValues>) => setValues((previous) => ({ ...previous, ...patch }));

  const handleSubmit = async () => {
    await storeDomainDkim(domain, request);
    // Not kept once sent
    update({ privateKey: "" });
    await onStored();
  };

  return (
    <FormDialog
      open
      onClose={onClose}
      title={labels.title}
      submitLabel={labels.submit}
      submitDisabled={problem !== null || keyMissing || keyProblem !== null}
      onSubmit={handleSubmit}
      className="max-w-lg max-h-[90vh] overflow-y-auto"
    >
      {current && (
        <p role="note" className={NOTE_CLASS}>
          {t("domains.dkim.rotateWarning", { selector: current.selector })}
        </p>
      )}
      <SelectorField
        fieldId={fieldId}
        domain={domain}
        selector={values.selector}
        problem={problem}
        currentSelector={current?.selector}
        onChange={(selector) => update({ selector })}
      />
      <KeySourceFields fieldId={fieldId} values={values} keyProblem={keyProblem} update={update} />
      <p role="note" className={NOTE_CLASS}>
        {t(values.keySource === "provide" ? "domains.dkim.signsRightAwayOwnKey" : "domains.dkim.signsRightAway")}
      </p>
      <p className="text-xs text-gray-500">{t("domains.dkim.cacheRetention")}</p>
      <CommandPreview command={storeDkimCommand(domain, request)} />
    </FormDialog>
  );
}

interface SelectorFieldProps {
  fieldId: string;
  domain: string;
  selector: string;
  problem: SelectorProblem | null;
  currentSelector?: string;
  onChange: (selector: string) => void;
}

function SelectorField({ fieldId, domain, selector, problem, currentSelector, onChange }: SelectorFieldProps) {
  const { t } = useTranslation();
  const name = dnsRecordName({ selector: selector.trim(), domain });

  const hint = () => {
    if (problem === "invalid") return t("domains.dkim.invalidSelector");
    if (problem === "tooLong") return t("domains.dkim.selectorTooLong", { name, max: MAX_DNS_NAME_LENGTH });
    return t("domains.dkim.recordNamePreview", { name });
  };

  return (
    <div>
      <label htmlFor={`${fieldId}-selector`} className="text-sm font-medium">{t("domains.dkim.selector")}</label>
      <input
        id={`${fieldId}-selector`}
        autoFocus
        required
        value={selector}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={problem !== null}
        aria-describedby={`${fieldId}-selector-hint`}
        className={`${FIELD_CLASS} font-mono`}
      />
      <p id={`${fieldId}-selector-hint`} className={`mt-1 text-xs break-all ${problem ? "text-red-600" : "text-gray-500"}`}>
        {hint()}
      </p>
      {currentSelector === selector.trim() && <p className="mt-1 text-xs text-orange-700">{t("domains.dkim.sameSelector")}</p>}
    </div>
  );
}

interface KeySourceProps {
  fieldId: string;
  values: DkimValues;
  keyProblem: KeySizeProblem | null;
  update: (patch: Partial<DkimValues>) => void;
}

function KeySourceFields({ fieldId, values, keyProblem, update }: KeySourceProps) {
  const { t } = useTranslation();

  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("domains.dkim.keySource")}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name={`${fieldId}-key`} checked={values.keySource === "generate"} onChange={() => update({ keySource: "generate", privateKey: "" })} />
          {t("domains.dkim.generateKey")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name={`${fieldId}-key`} checked={values.keySource === "provide"} onChange={() => update({ keySource: "provide" })} />
          {t("domains.dkim.provideKey")}
        </label>
      </fieldset>
      {values.keySource === "provide" && (
        <PrivateKeyField
          fieldId={fieldId}
          privateKey={values.privateKey}
          problem={keyProblem}
          onChange={(privateKey) => update({ privateKey })}
        />
      )}
    </>
  );
}

interface PrivateKeyFieldProps {
  fieldId: string;
  privateKey: string;
  problem: KeySizeProblem | null;
  onChange: (privateKey: string) => void;
}

const KEY_BITS_BOUNDS = { min: MIN_DKIM_KEY_BITS, max: MAX_DKIM_KEY_BITS };

// A readable key outside the bounds tmail-backend accepts is flagged here and not sent
function PrivateKeyField({ fieldId, privateKey, problem, onChange }: PrivateKeyFieldProps) {
  const { t } = useTranslation();
  const hintId = `${fieldId}-key-hint`;
  const errorId = `${fieldId}-key-error`;

  return (
    <div>
      <label htmlFor={`${fieldId}-key`} className="text-sm font-medium">{t("domains.dkim.privateKey")}</label>
      <textarea
        id={`${fieldId}-key`}
        value={privateKey}
        onChange={(e) => onChange(e.target.value)}
        rows={6}
        spellCheck={false}
        autoComplete="off"
        placeholder="-----BEGIN PRIVATE KEY-----"
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${errorId} ${hintId}` : hintId}
        className={`${FIELD_CLASS} font-mono text-xs`}
      />
      {problem && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-red-600">
          {t(`domains.dkim.keySizeProblem.${problem}`, { bits: rsaKeyBits(privateKey), ...KEY_BITS_BOUNDS })}
        </p>
      )}
      <p id={hintId} className="mt-1 text-xs text-gray-500">
        {t("domains.dkim.privateKeyHint", KEY_BITS_BOUNDS)} <code className="break-all">{OPENSSL_COMMAND}</code>
      </p>
    </div>
  );
}
