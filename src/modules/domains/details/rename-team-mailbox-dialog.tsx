import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { useToast } from "@/hooks/use-toast";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { addUserAlias } from "@/modules/users/api-client";
import { renameTeamMailbox } from "../api-client";
import { TEAM_MAILBOX_NAME_MAX_LENGTH } from "./team-mailbox-name";
import { RenameFailure, renameFailure, renameProblem } from "./team-mailbox-rename";
const addressOf = (name: string, domain: string) => `${name}@${domain}`;

interface Props {
  domain: string;
  name: string;
  open: boolean;
  onClose: () => void;
  /** The team mailbox now holds `newName`. */
  onRenamed: (newName: string) => void;
  /** The server state is no longer the one shown: the team mailbox is gone, or half renamed. */
  onStale?: () => void;
  /** The other team mailboxes of the domain, when listed: a new name among them is refused before sending. */
  existingNames?: readonly string[];
}

export default function RenameTeamMailboxDialog({ domain, name, open, onClose, onRenamed, onStale, existingNames }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const canAddAlias = useIsAllowed("PUT", "/address/aliases/{username}/sources/{source}");
  const fieldId = useId();
  const [newName, setNewName] = useState("");
  const [keepOldAddress, setKeepOldAddress] = useState(true);
  const [failure, setFailure] = useState<RenameFailure | null>(null);
  // Reset on every opening: a new rename starts from an empty field
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setNewName("");
      setKeepOldAddress(true);
      setFailure(null);
    }
  }

  const typedName = newName.trim();
  const problem = typedName ? renameProblem(name, typedName) : null;
  const oldAddress = addressOf(name, domain);
  const newAddress = addressOf(typedName, domain);
  const addsAlias = canAddAlias && keepOldAddress;

  const validate = () =>
    existingNames?.includes(typedName) ? t("domains.teamMailboxRename.alreadyExists", { name: typedName }) : null;

  const keepReceivingOldAddress = async () => {
    try {
      await addUserAlias(newAddress, oldAddress);
    } catch (err) {
      toast({
        title: t("domains.teamMailboxRename.aliasFailed", { source: oldAddress, destination: newAddress }),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  // A refusal stays in the dialog with the typed name; the server message is shown under its meaning
  const handleRename = async () => {
    setFailure(null);
    try {
      await renameTeamMailbox(domain, name, typedName);
    } catch (err) {
      const kind = renameFailure(err);
      setFailure(kind);
      if (kind === "missing" || kind === "partial") onStale?.();
      throw err;
    }
    toast({ title: t("domains.teamMailboxRename.renamed", { from: oldAddress, to: newAddress }) });
    if (addsAlias) await keepReceivingOldAddress();
    onRenamed(typedName);
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={t("domains.teamMailboxRename.title", { address: oldAddress })}
      submitLabel={t("domains.teamMailboxRename.submit")}
      submitDisabled={!typedName || problem !== null}
      validate={validate}
      onSubmit={handleRename}
      className="max-w-lg"
    >
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium">{t("domains.teamMailboxRename.newName")}</label>
        <div className="flex items-center gap-1">
          <input
            id={fieldId}
            type="text"
            autoFocus
            value={newName}
            onChange={(e) => { setNewName(e.target.value); setFailure(null); }}
            placeholder={name}
            aria-invalid={problem !== null}
            aria-describedby={`${fieldId}-hint ${fieldId}-preview${problem ? ` ${fieldId}-problem` : ""}`}
            className={FIELD_CLASS}
          />
          <span className="mt-1 shrink-0 text-sm text-gray-500">@{domain}</span>
        </div>
        <div className="mt-1 flex justify-between gap-2 text-xs text-gray-500">
          <p id={`${fieldId}-hint`}>{t("domains.teamMailboxes.nameHint", { max: TEAM_MAILBOX_NAME_MAX_LENGTH })}</p>
          <p className={`shrink-0 tabular-nums ${problem === "tooLong" ? "text-red-600" : ""}`}>
            {typedName.length} / {TEAM_MAILBOX_NAME_MAX_LENGTH}
          </p>
        </div>
        <p id={`${fieldId}-preview`} className="mt-1 text-sm break-all">
          {t("domains.teamMailboxRename.preview")} <strong>{typedName ? newAddress : "—"}</strong>
        </p>
        {problem && (
          <p id={`${fieldId}-problem`} role="alert" className="mt-1 text-sm text-red-600">
            {problem === "unchanged"
              ? t("domains.teamMailboxRename.unchanged")
              : t(`domains.teamMailboxes.nameProblem.${problem}`, { max: TEAM_MAILBOX_NAME_MAX_LENGTH })}
          </p>
        )}
      </div>
      <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
        <li>{t("domains.teamMailboxRename.oldAddressStops", { address: oldAddress })}</li>
        <li>{t("domains.teamMailboxRename.vaultNotMoved", { address: oldAddress })}</li>
        <li>{t("domains.teamMailboxRename.notAtomic")}</li>
      </ul>
      {canAddAlias && (
        <div className="flex items-start gap-2">
          <Checkbox
            id={`${fieldId}-alias`}
            className="mt-0.5"
            checked={keepOldAddress}
            onCheckedChange={(checked) => setKeepOldAddress(checked === true)}
          />
          <label htmlFor={`${fieldId}-alias`} className="text-sm">
            {t("domains.teamMailboxRename.keepOldAddress", { source: oldAddress, destination: typedName ? newAddress : addressOf("…", domain) })}
          </label>
        </div>
      )}
      {failure && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {t(`domains.teamMailboxRename.failure.${failure}`, { from: oldAddress, to: newAddress })}
        </p>
      )}
    </FormDialog>
  );
}
