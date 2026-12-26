import { useTranslation } from "react-i18next";

/** A step of a user task (deletion, rename), as named by WebAdmin, with the key of what it does. */
export interface TaskStep {
  name: string;
  descriptionKey: string;
}

interface Props {
  id: string;
  steps: readonly TaskStep[];
}

/** The steps offered while typing a "Resume from step" field, each with what it does; any other step can still be typed. */
export default function TaskStepSuggestions({ id, steps }: Props) {
  const { t } = useTranslation();
  return (
    <datalist id={id}>
      {steps.map(({ name, descriptionKey }) => <option key={name} value={name} label={t(descriptionKey)} />)}
    </datalist>
  );
}
