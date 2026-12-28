import { useTranslation } from "react-i18next";
import { CalendarNameProblem } from "../calendar-name";

/**
 * Why the typed calendar name is refused, under its field (to be named by its `aria-describedby`).
 * The height is reserved: the message appearing does not move the fields below.
 */
export default function CalendarNameHint({ id, problem }: { id: string; problem: CalendarNameProblem | null }) {
  const { t } = useTranslation();
  return (
    <p id={id} className="min-h-4 mt-1 text-xs text-red-600">
      {problem && t(`domains.calendarName.${problem}`)}
    </p>
  );
}
