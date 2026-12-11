import { useTranslation } from "react-i18next";
import { TaskProps, taskDescriptionKey } from "./types";
import TaskRow from "@/components/custom/task-row";
import { defaultCommand } from "./components/command-preview";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useTaskDialog } from "./use-task-dialog";

export default function TaskContainer(task: TaskProps) {
  const { nameKey, command, doc, params, allowanceCheck, risk = "safe" } = task;
  const { t } = useTranslation();
  const openTaskDialog = useTaskDialog(task);
  const isAllowed = useIsAllowed(allowanceCheck?.verb ?? "POST", allowanceCheck?.pattern ?? "");

  if (allowanceCheck && !isAllowed) return null;

  return (
    <TaskRow
      title={t(nameKey)}
      description={t(taskDescriptionKey(nameKey))}
      doc={doc}
      risk={risk}
      command={defaultCommand(command, params)}
      onRun={() => openTaskDialog()}
    />
  );
}
