import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, RotateCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import ErrorDisplayer from "@/components/custom/error-displayer";
import UnavailableFeature from "@/components/custom/unavailable-feature";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import { Button } from "@/components/ui/button";
import { isMissingRoute } from "@/lib/missing-route";
import { markFeatureUnavailable, useFeatureUnavailable } from "@/lib/unavailable-features";
import { DkimConfiguration, deleteDomainDkim, getDomainDkim } from "../api-client";
import DomainDkimDialog from "./domain-dkim-dialog";

interface Props {
  domain: string;
}

const DKIM_DOC_URL =
  "https://github.com/linagora/tmail-backend/blob/master/docs/modules/ROOT/pages/tmail-backend/webadmin.adoc#domain-dkim";

function useDkimConfiguration(domain: string, enabled: boolean) {
  const [configuration, setConfiguration] = useState<DkimConfiguration | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const refresh = useCallback(async () => {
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
    if (enabled) refresh();
  }, [enabled, refresh]);

  return { configuration, loading, error, refresh };
}

export default function DomainDkim({ domain }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canView = useIsAllowed("GET", "/domains/{domain}/dkim");
  const canEdit = useIsAllowed("PUT", "/domains/{domain}/dkim");
  const canDelete = useIsAllowed("DELETE", "/domains/{domain}/dkim");

  const [open, setOpen, openContentId] = useSectionOpen("dkim");
  const unavailable = useFeatureUnavailable("dkim");
  const { configuration, loading, error, refresh } = useDkimConfiguration(domain, canView && open && !unavailable);
  const [dialogOpen, setDialogOpen] = useState(false);

  if (!canView) return null;

  const handleSaved = () => {
    setDialogOpen(false);
    toast({ title: t("domains.dkim.saved") });
    refresh();
  };

  const handleDelete = async () => {
    const confirmed = await confirm({
      header: t("domains.dkim.deleteTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: t("domains.dkim.deleteConfirm", { domain }),
    });
    if (!confirmed) return;
    try {
      await deleteDomainDkim(domain);
      toast({ title: t("domains.dkim.deleted") });
      await refresh();
    } catch (err) {
      toast({ title: t("domains.dkim.errorDeleting"), description: <ErrorDisplayer error={err} /> });
    }
  };

  const loaded = !loading && !error;

  return (
    <div className="mt-6">
      <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
        {t("domains.dkim.title")}
      </SectionToggle>

      {open && unavailable && (
        <div id={openContentId}>
          <UnavailableFeature title={t("domains.dkim.unavailableTitle")} text={t("domains.dkim.unavailableText")} docUrl={DKIM_DOC_URL} />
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
          {loaded && configuration && <DkimConfigurationView configuration={configuration} />}
          {loaded && !configuration && <p className="text-sm text-gray-500">{t("domains.dkim.empty")}</p>}
          {loaded && (canEdit || (canDelete && configuration)) && (
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <Button size="sm" onClick={() => setDialogOpen(true)} className="rounded-sm">
                  {configuration ? <RotateCw className="w-4 h-4 mr-1" /> : <KeyRound className="w-4 h-4 mr-1" />}
                  {t(configuration ? "domains.dkim.rotate" : "domains.dkim.configure")}
                </Button>
              )}
              {canDelete && configuration && (
                <Button size="sm" variant="destructive" onClick={handleDelete} className="rounded-sm">
                  <Trash2 className="w-4 h-4 mr-1" />
                  {t("domains.dkim.delete")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {dialogOpen && (
        <DomainDkimDialog domain={domain} current={configuration} onClose={() => setDialogOpen(false)} onSaved={handleSaved} />
      )}
    </div>
  );
}

function DkimConfigurationView({ configuration }: { configuration: DkimConfiguration }) {
  const { t } = useTranslation();
  const { dnsRecord } = configuration;
  return (
    <div className="bg-gray-50 rounded-2 p-4 space-y-2 text-sm">
      <dl className="space-y-2">
        <CopyableFact label={t("domains.dkim.selector")} value={configuration.selector} />
        <CopyableFact label={t("domains.dkim.recordName")} value={dnsRecord.name} />
        <CopyableFact label={t("domains.dkim.recordType")} value={dnsRecord.type} />
        <CopyableFact label={t("domains.dkim.recordValue")} value={dnsRecord.value} />
      </dl>
      <p className="text-xs text-gray-500">{t("domains.dkim.splitNote")}</p>
      <details>
        <summary className="cursor-pointer text-xs font-medium">{t("domains.dkim.publicKey")}</summary>
        <code className="block mt-1 font-mono text-xs break-all select-text">{configuration.publicKey}</code>
      </details>
      <p className="text-xs text-gray-500">{t("domains.dkim.privateKeyNeverShown")}</p>
    </div>
  );
}

function CopyableFact({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const copy = () => {
    navigator.clipboard?.writeText(value)
      .then(() => toast({ title: t("common.copied") }))
      .catch(() => { /* the value stays selectable */ });
  };

  return (
    <div>
      <dt className="text-xs font-medium text-gray-500">{label}</dt>
      <dd className="flex items-start gap-1 min-w-0">
        <code className="min-w-0 font-mono text-xs break-all whitespace-pre-wrap select-text">{value}</code>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 p-1 rounded-md hover:bg-gray-200"
          title={t("domains.dkim.copy", { item: label })}
          aria-label={t("domains.dkim.copy", { item: label })}
        >
          <Copy className="w-3 h-3" aria-hidden="true" />
        </button>
      </dd>
    </div>
  );
}
