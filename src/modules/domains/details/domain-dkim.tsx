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
import {
  DEFAULT_SELECTOR,
  DkimValues,
  MAX_DNS_NAME_LENGTH,
  MAX_TXT_STRING_LENGTH,
  OPENSSL_COMMAND,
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
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canView = useIsAllowed("GET", "/domains/{domain}/dkim");
  const canStore = useIsAllowed("PUT", "/domains/{domain}/dkim");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}/dkim");

  const [open, setOpen, openContentId] = useSectionOpen("dkim", defaultOpen ?? false);
  const unavailable = useFeatureUnavailable("dkim");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // undefined until loaded, null when the domain has none
  const [configuration, setConfiguration] = useState<DkimConfiguration | null | undefined>(undefined);
  const [dialogOpen, setDialogOpen] = useState(false);

  const fetchConfiguration = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setConfiguration(await getDomainDkim(domain));
    } catch (err) {
      if (isMissingRoute(err)) markFeatureUnavailable("dkim");
      else setError(err);
    } finally {
      setLoading(false);
    }
  }, [domain]);

  useEffect(() => {
    if (open && canView && !unavailable) fetchConfiguration();
  }, [open, canView, unavailable, fetchConfiguration]);

  if (!canView) return null;

  const handleStored = async () => {
    await fetchConfiguration();
    toast({ title: t("domains.dkim.stored"), description: t("domains.dkim.storedHint") });
  };

  const handleDelete = () =>
    confirm({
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
        setConfiguration(null);
        toast({ title: t("domains.dkim.deleted", { domain }) });
      },
    });

  const loaded = !loading && !error && configuration !== undefined;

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
          {loading && <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />}
          {!!error && (
            <div className="text-red-500 text-sm">
              <ErrorDisplayer error={error} />
            </div>
          )}

          {loaded && configuration === null && (
            <div className="p-4 bg-gray-50 rounded-2 space-y-3 text-sm">
              <p>{t("domains.dkim.empty")}</p>
              {canStore && (
                <Button size="sm" className="rounded-sm" onClick={() => setDialogOpen(true)}>
                  <KeyRound className="w-4 h-4 mr-1" aria-hidden="true" />
                  {t("domains.dkim.configure")}
                </Button>
              )}
            </div>
          )}

          {loaded && configuration && (
            <>
              <DkimRecord domain={domain} configuration={configuration} />
              {(canStore || canDelete) && (
                <div className="flex flex-wrap gap-2">
                  {canStore && (
                    <Button size="sm" className="rounded-sm" onClick={() => setDialogOpen(true)}>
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
              )}
            </>
          )}

          {loaded && <p className="text-xs text-gray-500">{t("domains.dkim.privateKeyNeverShown")}</p>}
        </div>
      )}

      {/* Mounted only while open: the private key typed is dropped with the dialog */}
      {dialogOpen && (
        <ConfigureDkimDialog
          domain={domain}
          current={configuration ?? null}
          onClose={() => setDialogOpen(false)}
          onStored={handleStored}
        />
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
  const rotating = current !== null;
  const request = toDkimRequest(values);
  const problem = selectorProblem(values.selector, domain);
  const keyMissing = values.keySource === "provide" && !values.privateKey.trim();
  const reusesSelector = current !== null && request.selector === current.selector;

  const update = (patch: Partial<DkimValues>) => setValues((previous) => ({ ...previous, ...patch }));

  const selectorHint = () => {
    if (problem === "invalid") return t("domains.dkim.invalidSelector");
    if (problem === "tooLong") return t("domains.dkim.selectorTooLong", { name: dnsRecordName(request.selector, domain), max: MAX_DNS_NAME_LENGTH });
    return t("domains.dkim.recordNamePreview", { name: dnsRecordName(request.selector, domain) });
  };

  const handleSubmit = async () => {
    await storeDomainDkim(domain, request);
    // Not kept once sent
    setValues((previous) => ({ ...previous, privateKey: "" }));
    await onStored();
  };

  const title = rotating ? t("domains.dkim.rotateTitle", { domain }) : t("domains.dkim.configureTitle", { domain });

  return (
    <FormDialog
      open
      onClose={onClose}
      title={title}
      submitLabel={rotating ? t("domains.dkim.rotate") : t("domains.dkim.configure")}
      submitDisabled={problem !== null || keyMissing}
      onSubmit={handleSubmit}
      className="max-w-lg max-h-[90vh] overflow-y-auto"
    >
      {current && (
        <p role="note" className={NOTE_CLASS}>
          {t("domains.dkim.rotateWarning", { selector: current.selector })}
        </p>
      )}
      <div>
        <label htmlFor={`${fieldId}-selector`} className="text-sm font-medium">{t("domains.dkim.selector")}</label>
        <input
          id={`${fieldId}-selector`}
          autoFocus
          required
          value={values.selector}
          onChange={(e) => update({ selector: e.target.value })}
          aria-invalid={problem !== null}
          aria-describedby={`${fieldId}-selector-hint`}
          className={`${FIELD_CLASS} font-mono`}
        />
        <p id={`${fieldId}-selector-hint`} className={`mt-1 text-xs break-all ${problem ? "text-red-600" : "text-gray-500"}`}>
          {selectorHint()}
        </p>
        {reusesSelector && <p className="mt-1 text-xs text-orange-700">{t("domains.dkim.sameSelector")}</p>}
      </div>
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
        <div>
          <label htmlFor={`${fieldId}-key`} className="text-sm font-medium">{t("domains.dkim.privateKey")}</label>
          <textarea
            id={`${fieldId}-key`}
            value={values.privateKey}
            onChange={(e) => update({ privateKey: e.target.value })}
            rows={6}
            spellCheck={false}
            autoComplete="off"
            placeholder="-----BEGIN PRIVATE KEY-----"
            aria-describedby={`${fieldId}-key-hint`}
            className={`${FIELD_CLASS} font-mono text-xs`}
          />
          <p id={`${fieldId}-key-hint`} className="mt-1 text-xs text-gray-500">
            {t("domains.dkim.privateKeyHint")} <code className="break-all">{OPENSSL_COMMAND}</code>
          </p>
        </div>
      )}
      <p role="note" className={NOTE_CLASS}>
        {t(values.keySource === "provide" ? "domains.dkim.signsRightAwayOwnKey" : "domains.dkim.signsRightAway")}
      </p>
      <p className="text-xs text-gray-500">{t("domains.dkim.cacheRetention")}</p>
      <CommandPreview command={storeDkimCommand(domain, request)} />
    </FormDialog>
  );
}
