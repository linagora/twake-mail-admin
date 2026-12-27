import { Users, BookMarked, Mailbox, Gauge, Zap, ListChecks, Globe, Languages, Mails, KeyRound } from "lucide-react";
import Logo from "@/assets/images/logo.svg";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { useLocation } from "react-router";
import { SidebarNavGroups } from "@/components/sidebar-nav-item";
import { type NavGroup, visibleNavGroups } from "@/components/nav-groups";
import { useTranslation } from "react-i18next";
import { useDomain } from "./domain-context";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { SidebarLogoutButton } from "@/components/sidebar-logout-button";
import { supportedLanguages } from "@/i18n";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const currentLang =
    supportedLanguages.find((l) => i18n.language?.startsWith(l.code)) ?? supportedLanguages[0];
  return (
    <SidebarMenuItem>
      <div className="flex items-center gap-2 px-2">
        <Languages className="h-4 w-4 shrink-0" />
        <Select value={currentLang.code} onValueChange={(code) => i18n.changeLanguage(code)}>
          <SelectTrigger title={t("sidebar.language")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {supportedLanguages.map((l) => (
              <SelectItem key={l.code} value={l.code}>
                {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </SidebarMenuItem>
  );
}

export function DomainSidebar() {
  const domain = useDomain();
  const location = useLocation();
  const { t } = useTranslation();
  const canUsers = useIsAllowed("GET", "/domains/{domain}/users");
  const canAliases = useIsAllowed("GET", "/domains/{domain}/aliases");
  const canTeamMailboxes = useIsAllowed("GET", "/domains/{domain}/team-mailboxes");
  const canQuota = useIsAllowed("GET", "/quota/domains/{domain}");
  const canRateLimiting = useIsAllowed("GET", "/domains/{domain}/ratelimits");
  const canDkim = useIsAllowed("GET", "/domains/{domain}/dkim");
  // Gate on the routes a domain administrator calls: GET /mailingLists and GET /tasks span
  // every tenant, a profile must not have to grant them for these entries to show.
  const canMailingLists = useIsAllowed("GET", "/mailingLists?domain={domain}");
  // The Tasks page starts the domain tasks of DomainTasks, lists the tasks of the domain
  // (GET /domains/{domain}/tasks, never GET /tasks) and opens their details.
  const canTasks = [
    useIsAllowed("GET", "/domains/{domain}/tasks"),
    useIsAllowed("POST", "/domains/{domain}/signature-templates?action=apply"),
    useIsAllowed("POST", "/domains/{domain}?action=deleteData"),
    useIsAllowed("POST", "/domains/{domain}/templates?action=provision&from={sourceUser}"),
    useIsAllowed("GET", "/domains/{domain}/tasks/{id}"),
  ].some(Boolean);

  // Grouped like the global sidebar, by what the operator comes to do
  const GROUPS: NavGroup[] = [
    { label: t("sidebar.groupDirectory"), items: [
      { title: t("domainAdminPages.users"),         url: "/users",          icon: Users },
      { title: t("domainAdminPages.teamMailboxes"), url: "/team-mailboxes", icon: Mailbox },
      { title: t("domainAdminPages.mailingLists"),  url: "/mailing-lists",  icon: Mails },
      { title: t("domainAdminPages.domainAliases"), url: "/aliases",        icon: BookMarked },
    ] },
    { label: t("sidebar.groupDomainSettings"), items: [
      { title: t("domainAdminPages.quota"),         url: "/quota",          icon: Gauge },
      { title: t("domainAdminPages.rateLimiting"),  url: "/rate-limiting",  icon: Zap },
      { title: t("domainAdminPages.dkim"),          url: "/dkim",           icon: KeyRound },
    ] },
    { label: t("sidebar.groupMaintenance"), items: [
      { title: t("domainAdminPages.tasks"),         url: "/tasks",          icon: ListChecks },
    ] },
  ];

  const VISIBILITY: Record<string, boolean> = {
    "/users": canUsers,
    "/aliases": canAliases,
    "/team-mailboxes": canTeamMailboxes,
    "/quota": canQuota,
    "/rate-limiting": canRateLimiting,
    "/dkim": canDkim,
    "/mailing-lists": canMailingLists,
    "/tasks": canTasks,
  };

  const groups = visibleNavGroups(GROUPS, VISIBILITY);

  return (
    <Sidebar variant="inset">
      <SidebarHeader className="px-4 py-4 space-y-3">
        <img className="w-full" src={Logo} />
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-muted-foreground shrink-0" />
            <span className="text-lg font-bold truncate" title={domain}>{domain}</span>
          </div>
          <p className="text-base font-bold text-muted-foreground">{t("domainAdminPages.domainAdmin")}</p>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label={t("sidebar.title")} className="flex flex-col gap-2">
          <SidebarNavGroups groups={groups} isActive={(url) => location.pathname.startsWith(url)} />
        </nav>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter>
        <SidebarMenu>
          <LanguageSelector />
          <SidebarLogoutButton />
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
