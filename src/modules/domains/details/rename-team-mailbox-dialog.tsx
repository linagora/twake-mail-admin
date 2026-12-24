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
import { isStaleFailure, RenameFailure, renameFailure, RenameProblem, renameProblem } from "./team-mailbox-rename";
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
  const newAddress = addressOf(typedName || "…", domain);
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
      if (isStaleFailure(kind)) onStale?.();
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
      <NewNameField
        fieldId={fieldId}
        name={name}
        domain={domain}
        value={newName}
        onChange={(value) => { setNewName(value); setFailure(null); }}
        typedName={typedName}
        newAddress={newAddress}
        problem={problem}
      />
      <RenameConsequences oldAddress={oldAddress} addsAlias={addsAlias} />
      {canAddAlias && (
        <KeepOldAddressCheckbox
          id={`${fieldId}-alias`}
          checked={keepOldAddress}
          onChange={setKeepOldAddress}
          source={oldAddress}
          destination={newAddress}
        />
      )}
      {failure && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {t(`domains.teamMailboxRename.failure.${failure}`, { from: oldAddress, to: newAddress })}
        </p>
      )}
    </FormDialog>
  );
}

interface NewNameFieldProps {
  fieldId: string;
  name: string;
  domain: string;
  value: string;
  onChange: (value: string) => void;
  typedName: string;
  newAddress: string;
  problem: RenameProblem | null;
}

function NewNameField({ fieldId, name, domain, value, onChange, typedName, newAddress, problem }: NewNameFieldProps) {
  const { t } = useTranslation();
  const problemId = `${fieldId}-problem`;
  return (
    <div>
      <label htmlFor={fieldId} className="text-sm font-medium">{t("domains.teamMailboxRename.newName")}</label>
      <div className="flex items-center gap-1">
        <input
          id={fieldId}
          type="text"
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={name}
          aria-invalid={problem !== null}
          aria-describedby={[`${fieldId}-hint`, `${fieldId}-preview`, problem && problemId].filter(Boolean).join(" ")}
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
      {problem && <NameProblem id={problemId} problem={problem} />}
    </div>
  );
}

function NameProblem({ id, problem }: { id: string; problem: RenameProblem }) {
  const { t } = useTranslation();
  const message = problem === "unchanged"
    ? t("domains.teamMailboxRename.unchanged")
    : t(`domains.teamMailboxes.nameProblem.${problem}`, { max: TEAM_MAILBOX_NAME_MAX_LENGTH });
  return <p id={id} role="alert" className="mt-1 text-sm text-red-600">{message}</p>;
}

// The old address keeps receiving mail when the alias is added: it only stops otherwise
function RenameConsequences({ oldAddress, addsAlias }: { oldAddress: string; addsAlias: boolean }) {
  const { t } = useTranslation();
  return (
    <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
      {!addsAlias && <li>{t("domains.teamMailboxRename.oldAddressStops", { address: oldAddress })}</li>}
      <li>{t("domains.teamMailboxRename.vaultNotMoved", { address: oldAddress })}</li>
      <li>{t("domains.teamMailboxRename.notAtomic")}</li>
    </ul>
  );
}

interface KeepOldAddressCheckboxProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  source: string;
  destination: string;
}

function KeepOldAddressCheckbox({ id, checked, onChange, source, destination }: KeepOldAddressCheckboxProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" checked={checked} onCheckedChange={(state) => onChange(state === true)} />
      <label htmlFor={id} className="text-sm">
        {t("domains.teamMailboxRename.keepOldAddress", { source, destination })}
      </label>
    </div>
  );
}
