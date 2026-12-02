import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";

/** A step of a deletion task, as named by WebAdmin, with the key of what it deletes. */
export interface DeletionStep {
  name: string;
  descriptionKey: string;
}

interface Props {
  onChange: (fromStep: string) => void;
  fromStepPlaceholderKey?: string;
  // Offered while typing, each with what it deletes; any other step can still be typed
  steps?: readonly DeletionStep[];
}

/**
 * Only the resume step of a deletion is typed: it is an advanced, rarely needed field,
 * kept closed so that the dialog never opens with the focus in it.
 */
export default function DeleteUserDataForm({ onChange, fromStepPlaceholderKey = "deleteUserDataForm.fromStepPlaceholder", steps = [] }: Props) {
  const { t } = useTranslation();
  const fromStepId = useId();
  const stepsId = `${fromStepId}-steps`;
  const hasSteps = steps.length > 0;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">{t("deleteUserDataForm.advanced")}</summary>
      <div className="mt-2">
        <label htmlFor={fromStepId} className="text-sm font-medium">{t("deleteUserDataForm.fromStep")}</label>
        <Input
          id={fromStepId}
          type="text"
          className="mt-1"
          placeholder={t(fromStepPlaceholderKey)}
          list={hasSteps ? stepsId : undefined}
          aria-describedby={`${fromStepId}-help`}
          onChange={(e) => onChange(e.target.value)}
        />
        {hasSteps && (
          <datalist id={stepsId}>
            {steps.map(({ name, descriptionKey }) => <option key={name} value={name} label={t(descriptionKey)} />)}
          </datalist>
        )}
        <p id={`${fromStepId}-help`} className="text-xs text-muted-foreground mt-1">{t("deleteUserDataForm.fromStepHelp")}</p>
      </div>
    </details>
  );
}
