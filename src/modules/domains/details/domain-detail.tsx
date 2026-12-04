import { useCallback, useState } from "react";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import DomainQuotaSection from "./domain-quota";
import DomainAliases from "./domain-aliases";
import DomainTeamMailboxes, { type TeamMailboxContactChange } from "./domain-team-mailboxes";
import DomainContacts from "./domain-contacts";
import DomainTasks from "./domain-tasks";
import DomainSignatureTemplates from "./domain-signature-templates";
import DomainDkim from "./domain-dkim";
import DomainJmapReport from "./domain-jmap-report";
import { DomainSummary } from "./domain-summary";
import RateLimitsSection from "@/components/custom/rate-limits-section";
import { getDomainRateLimits, updateDomainRateLimits } from "../api-client";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { appConfig } from "@/lib/config";
import Header from "@/components/custom/header";
import { useBreadcrumbs } from "@/hooks/use-breadcrumbs";
import { ExpandCollapseAll, SectionsProvider } from "@/components/custom/collapsible-section";
import { showsDomainSections, useDomainState } from "./use-domain-state";
import { DomainStatePage } from "./no-domain";

export default function DomainDetail() {
  const { t } = useTranslation();
  const { domain } = useParams();
  const breadcrumbs = useBreadcrumbs();
  const canUpdateRateLimits = useIsAllowed("PUT", "/domains/{domain}/ratelimits");

  const fetchRateLimits = useCallback(() => getDomainRateLimits(domain!), [domain]);
  const updateRateLimits = useCallback((limits: any) => updateDomainRateLimits(domain!, limits), [domain]);
  const domainState = useDomainState(domain!);
  // A team mailbox comes with a contact: the Domain Contacts section follows its creation and deletion
  const [teamMailboxChange, setTeamMailboxChange] = useState<TeamMailboxContactChange | null>(null);

  if (!showsDomainSections(domainState)) {
    return <DomainStatePage domain={domain!} state={domainState} />;
  }

  return (
    <SectionsProvider page="domain">
    <Header headerTitle={domain} headerSubTitle={t("domains.detailKind")} breadcrumb={breadcrumbs.domains()} actions={<ExpandCollapseAll />} />
    <DomainSummary domain={domain!} />
    <div className="mt-4 p-4 bg-white rounded-2">

      <DomainQuotaSection domain={domain!} />
      <DomainAliases domain={domain!} />
      <DomainTeamMailboxes domain={domain!} onChanged={setTeamMailboxChange} />
      <DomainContacts domain={domain!} teamMailboxChange={teamMailboxChange} />
      {appConfig.application === 'MAIL' && <DomainSignatureTemplates domain={domain!} />}
      {appConfig.application === 'MAIL' && <DomainDkim domain={domain!} />}
      <RateLimitsSection fetchRateLimits={fetchRateLimits} updateRateLimits={updateRateLimits} canUpdate={canUpdateRateLimits} />
      <DomainJmapReport domain={domain!} />
      <DomainTasks domain={domain!} />
    </div>
    </SectionsProvider>
  );
}
