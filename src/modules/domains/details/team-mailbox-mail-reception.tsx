import { ReactNode, useCallback, useId, useRef } from "react";
import axios from "axios";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import {
  getTeamMailboxMailReception,
  MAIL_RECEPTION_UNAVAILABLE,
  MailReceptionKind,
  setTeamMailboxMailReception,
} from "../api-client";

const MAIL_RECEPTION_PATH = "/domains/{domain}/team-mailboxes/{mailbox}/mail-reception";
const REMOTE_MAIL_RECEPTION_PATH = "/domains/{domain}/team-mailboxes/{mailbox}/remote-mail-reception";

type Reception = { enabled: boolean } | typeof MAIL_RECEPTION_UNAVAILABLE;

// null: the status of that setting is not allowed for the current client
interface Receptions {
  mail: Reception | null;
  remote: Reception | null;
}

const isUnavailable = (receptions: Receptions) =>
  receptions.mail === MAIL_RECEPTION_UNAVAILABLE || receptions.remote === MAIL_RECEPTION_UNAVAILABLE;

const enabledOf = (reception: Reception | null): boolean | null =>
  reception === null || reception === MAIL_RECEPTION_UNAVAILABLE ? null : reception.enabled;

// A server predating the feature: nothing to show
const hasNothingToShow = (canView: boolean, receptions: Receptions | null) =>
  !canView || (receptions !== null && isUnavailable(receptions));

const isTurningMailReceptionOff = (kind: MailReceptionKind, next: boolean) => kind === "mail-reception" && !next;

const isNotFound = (err: unknown) => axios.isAxiosError(err) && err.response?.status === 404;

const failureTitleKey = (err: unknown) =>
  isNotFound(err) ? "domains.mailReception.notFound" : "domains.mailReception.error";

const savedTitleKey = (kind: MailReceptionKind, enabled: boolean) => {
  const setting = kind === "mail-reception" ? "mail" : "remote";
  return `domains.mailReception.${setting}${enabled ? "Enabled" : "Disabled"}`;
};

interface Props {
  domain: string;
  mailbox: string;
}

export default function TeamMailboxMailReception({ domain, mailbox }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canViewMail = useIsAllowed("GET", MAIL_RECEPTION_PATH);
  const canViewRemote = useIsAllowed("GET", REMOTE_MAIL_RECEPTION_PATH);
  const canSetMail = useIsAllowed("PUT", MAIL_RECEPTION_PATH);
  const canSetRemote = useIsAllowed("PUT", REMOTE_MAIL_RECEPTION_PATH);
  const canView = canViewMail || canViewRemote;

  const fetchReceptions = useCallback(async (): Promise<Receptions> => {
    const [mail, remote] = await Promise.all([
      canViewMail ? getTeamMailboxMailReception(domain, mailbox, "mail-reception") : null,
      canViewRemote ? getTeamMailboxMailReception(domain, mailbox, "remote-mail-reception") : null,
    ]);
    return { mail, remote };
  }, [domain, mailbox, canViewMail, canViewRemote]);
  const { data, isLoading, error, refreshSilently } = useFetchData<Receptions>(canView ? fetchReceptions : null);

  const [open, setOpen, openContentId] = useSectionOpen("mail-reception", true);
  // A second press while a change is being saved would send the same value again
  const isSaving = useRef(false);

  if (hasNothingToShow(canView, data)) return null;

  const mailEnabled = enabledOf(data?.mail ?? null);
  const remoteEnabled = enabledOf(data?.remote ?? null);

  const confirmDisablingReception = () =>
    confirm({
      header: t("domains.mailReception.disableTitle"),
      confirmLabel: t("domains.mailReception.turnOff"),
      message: (
        <div className="space-y-2">
          <p>{t("domains.mailReception.disableConfirm", { mailbox: `${mailbox}@${domain}` })}</p>
          <ul className="list-disc pl-5">
            <li>{t("domains.mailReception.disableBounce")}</li>
            <li>{t("domains.mailReception.disablePost")}</li>
          </ul>
        </div>
      ),
    });

  const approveChange = (kind: MailReceptionKind, next: boolean): Promise<boolean> =>
    isTurningMailReceptionOff(kind, next) ? confirmDisablingReception() : Promise.resolve(true);

  const toastSaved = (kind: MailReceptionKind, enabled: boolean) => toast({ title: t(savedTitleKey(kind, enabled)) });

  const toastFailure = (err: unknown) =>
    toast({ title: t(failureTitleKey(err)), description: <ErrorDisplayer error={err} /> });

  // The switches are reloaded silently: they stay mounted, so they keep the keyboard focus after a change
  const handleToggle = async (kind: MailReceptionKind, current: boolean) => {
    if (isSaving.current) return;
    const next = !current;
    if (!(await approveChange(kind, next))) return;
    isSaving.current = true;
    try {
      await setTeamMailboxMailReception(domain, mailbox, kind, next);
      toastSaved(kind, next);
    } catch (err) {
      toastFailure(err);
    } finally {
      isSaving.current = false;
      await refreshSilently();
    }
  };

  return (
    <div className="mt-6">
      <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
        {t("domains.mailReception.title")}
      </SectionToggle>
      {open && (
        <div id={openContentId} className="mt-2 space-y-2">
          {isLoading && <div className="h-16 w-full rounded-2 animate-pulse bg-gray-200" />}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}
          {!isLoading && mailEnabled !== null && (
            <ReceptionSwitch
              label={t("domains.mailReception.mail")}
              description={t("domains.mailReception.mailHelp")}
              enabled={mailEnabled}
              canToggle={canSetMail}
              onToggle={() => handleToggle("mail-reception", mailEnabled)}
            />
          )}
          {!isLoading && remoteEnabled !== null && (
            <ReceptionSwitch
              label={t("domains.mailReception.remote")}
              description={t("domains.mailReception.remoteHelp")}
              note={mailEnabled === false ? t("domains.mailReception.remoteNoEffect") : undefined}
              enabled={remoteEnabled}
              canToggle={canSetRemote}
              onToggle={() => handleToggle("remote-mail-reception", remoteEnabled)}
            />
          )}
        </div>
      )}
    </div>
  );
}

interface ReceptionSwitchProps {
  label: string;
  description: string;
  note?: ReactNode;
  enabled: boolean;
  canToggle: boolean;
  onToggle: () => void;
}

function ReceptionSwitch({ label, description, note, enabled, canToggle, onToggle }: ReceptionSwitchProps) {
  const idPrefix = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-labelledby={`${idPrefix}-label`}
      aria-describedby={`${idPrefix}-description`}
      disabled={!canToggle}
      onClick={onToggle}
      style={!canToggle ? { cursor: "default", opacity: 0.6 } : undefined}
      className={`w-full flex items-center justify-between gap-4 px-6 py-4 rounded-2 border-2 transition-colors ${
        enabled ? "bg-blue-50 border-blue-400 hover:bg-blue-100" : "bg-gray-50 border-gray-300 hover:bg-gray-100"
      }`}
    >
      <div className="text-left">
        <p id={`${idPrefix}-label`} className="text-base font-semibold">{label}</p>
        <div id={`${idPrefix}-description`}>
          <p className="text-sm text-gray-500 mt-0.5">{description}</p>
          {note && <p className="text-sm text-orange-600 mt-0.5">{note}</p>}
        </div>
      </div>
      <div className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors ${enabled ? "bg-blue-500" : "bg-gray-300"}`}>
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
            enabled ? "translate-x-8" : "translate-x-1"
          }`}
        />
      </div>
    </button>
  );
}
