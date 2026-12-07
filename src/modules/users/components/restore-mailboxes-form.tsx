import { ChangeEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirmAppearance } from "@/components/custom/confirm-provider";
import { backupArchiveError, BackupArchiveError } from "../backup-archive";
import { RestoreMailboxesValues } from "../details/user-task-commands";

interface Props {
  username: string;
  onChange: (values: RestoreMailboxesValues) => void;
}

type ArchiveCheck = { state: "none" } | { state: "checking" } | { state: "valid"; file: File } | { state: "invalid"; error: BackupArchiveError };

const archiveOf = (check: ArchiveCheck): File | null => (check.state === "valid" ? check.file : null);

/**
 * Picks the backup to restore and whether to force it. Run stays disabled until the picked file
 * reads as a ZIP archive; forced, the dialog turns destructive and asks for the user name.
 */
export default function RestoreMailboxesForm({ username, onChange }: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const archiveId = `${idPrefix}-archive`;
  const archiveHelpId = `${idPrefix}-archive-help`;
  const forceId = `${idPrefix}-force`;
  const forceHelpId = `${idPrefix}-force-help`;
  const [check, setCheck] = useState<ArchiveCheck>({ state: "none" });
  const [force, setForce] = useState(false);
  const setAppearance = useConfirmAppearance();

  useEffect(() => {
    onChange({ archive: archiveOf(check), force });
  }, [check, force, onChange]);

  useEffect(() => {
    setAppearance({ confirmDisabled: check.state !== "valid" });
  }, [check.state, setAppearance]);

  useEffect(() => {
    setAppearance(force
      ? {
        destructive: true,
        confirmLabel: t("users.tasks.restoreBackup.forceConfirm"),
        consequence: t("users.tasks.restoreBackup.forceConsequence", { username }),
        typeToConfirm: username,
        typeToConfirmIgnoreCase: true,
      }
      : { destructive: false, confirmLabel: t("confirmTask.start"), consequence: undefined, typeToConfirm: undefined });
  }, [force, username, setAppearance, t]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setCheck({ state: "none" });
      return;
    }
    setCheck({ state: "checking" });
    const error = await backupArchiveError(file).catch((): BackupArchiveError => "users.tasks.restoreBackup.notZip");
    setCheck(error ? { state: "invalid", error } : { state: "valid", file });
  };

  return (
    <div className="space-y-4">
      <p>{t("users.tasks.restoreBackup.desc", { username })}</p>
      <div className="space-y-1">
        <label htmlFor={archiveId} className="text-sm font-medium">{t("users.tasks.restoreBackup.archive")}</label>
        <input
          id={archiveId}
          type="file"
          accept=".zip,application/zip"
          className="block text-sm"
          aria-invalid={check.state === "invalid"}
          aria-describedby={archiveHelpId}
          onChange={handleFile}
        />
        <p id={archiveHelpId} className={check.state === "invalid" ? "text-xs text-red-600" : "text-xs text-muted-foreground"}>
          {t(check.state === "invalid" ? check.error : "users.tasks.restoreBackup.archiveHint")}
        </p>
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id={forceId}
            checked={force}
            aria-describedby={forceHelpId}
            onCheckedChange={(checked) => setForce(!!checked)}
          />
          <label htmlFor={forceId} className="text-sm font-medium text-red-700">{t("users.tasks.restoreBackup.force")}</label>
        </div>
        <p id={forceHelpId} className="text-xs text-muted-foreground">{t("users.tasks.restoreBackup.forceHelp")}</p>
      </div>
    </div>
  );
}
