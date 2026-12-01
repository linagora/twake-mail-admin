import { Link } from "react-router";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import Header from "@/components/custom/header";
import { useBreadcrumbs } from "@/hooks/use-breadcrumbs";
import type { DomainState } from "./use-domain-state";

/** The notice of a domain the server does not manage: say so, and offer the way back. */
function NoDomainNotice({ domain }: { domain: string }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="mt-4 flex gap-2 items-start border-l-4 border-amber-500 bg-amber-50 text-amber-900 p-3 text-sm">
      <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="[overflow-wrap:anywhere]">{t("domains.noDomain.missing", { domain })}</p>
        <p>
          <Link to="/domains" className="text-blue-600 hover:underline">{t("domains.noDomain.back")}</Link>
        </p>
      </div>
    </div>
  );
}

/** The page of a domain still being checked (a placeholder) or that the server does not manage (a notice). */
export function DomainStatePage({ domain, state }: { domain: string; state: DomainState }) {
  const { t } = useTranslation();
  const breadcrumbs = useBreadcrumbs();
  return (
    <>
      <Header
        headerTitle={domain}
        headerSubTitle={t(state === "missing" ? "domains.noDomain.kind" : "domains.detailKind")}
        breadcrumb={breadcrumbs.domains()}
      />
      {state === "missing"
        ? <NoDomainNotice domain={domain} />
        : <div className="h-[58px] mt-4 rounded-2 animate-pulse bg-gray-200" />}
    </>
  );
}
