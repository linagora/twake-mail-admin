import { useTranslation } from "react-i18next";
import { AdditionalParams, TaskDetailResponse, TaskKey, TaskProps, taskDescriptionKey } from "./types";
import ArchivalNotice from "./components/archival-notice";
import ConfirmTaskContent from "./components/confirm-task-content";
import { useRunTask } from "@/hooks/use-run-task";
import { useConfirm } from "@/hooks/use-confirm";
import { useTaskCreatedToast } from "@/hooks/use-task-created-toast";

const isNotFound = (error: unknown) => (error as { response?: { status?: number } })?.response?.status === 404;

type TaskDialogProps = Pick<TaskProps, "nameKey" | "taskKey" | "mode" | "command" | "params" | "risk" | "consequenceKey" | "typeToConfirmKey" | "unavailableKey">;

/**
 * Opens the dialog of a Common Task, wherever its button is: its description, parameters and
 * command preview, then runs it and toasts the created task. `onEnded` refreshes what the task
 * changed, once it is known to have ended.
 */
export function useTaskDialog({ nameKey, taskKey, mode, command, params, risk = "safe", consequenceKey, typeToConfirmKey, unavailableKey }: TaskDialogProps) {
  const { t } = useTranslation();
  const toastTaskCreated = useTaskCreatedToast();
  const confirm = useConfirm();
  const runTask = useRunTask();

  return async (onEnded?: (task: TaskDetailResponse) => void) => {
    const name = t(nameKey);
    const paramValues: Record<string, string | boolean> = {};
    await confirm({
      header: name,
      consequence: consequenceKey && t(consequenceKey),
      ...(risk === "destructive" && {
        destructive: true,
        confirmLabel: t("confirm.deleteData"),
        typeToConfirm: typeToConfirmKey && t(typeToConfirmKey),
      }),
      describeError: (error) => (unavailableKey && isNotFound(error) ? t(unavailableKey) : null),
      message: (
        <ConfirmTaskContent
          message={<p>{t(taskDescriptionKey(nameKey))}</p>}
          command={command}
          params={params}
          notice={taskKey === TaskKey.CALENDAR_EVENT_ARCHIVAL
            ? (values) => <ArchivalNotice values={values} message={t("commonTasks.archiveAllWarning")} />
            : undefined}
          getParamValues={(key, value) => {
            paramValues[key] = value;
          }}
        />
      ),
      action: async () => {
        const taskId = await runTask(taskKey, mode, paramValues as AdditionalParams);
        toastTaskCreated(taskId, undefined, name, onEnded);
      },
    });
  };
}
