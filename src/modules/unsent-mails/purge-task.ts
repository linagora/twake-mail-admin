import { TaskKey, TaskProps } from "@/modules/common-tasks/types";
import { calendarWebadminDoc } from "@/lib/calendar-docs";

/**
 * Deletes, without sending them, the unsent mails older than a retention: run from Common
 * Tasks and from the Unsent Mails page, with the same dialog. Never sends the selection filters.
 */
export const PURGE_UNSENT_MAILS_TASK: TaskProps = {
  nameKey: 'commonTasks.purgeUnsentMails',
  group: 'cleanup',
  taskKey: TaskKey.PURGE_UNSENT_MAILS,
  command: 'curl -XPOST /unsentMails?action=purge',
  params: [
    { key: 'olderThan', defaultValue: '30d', type: 'input', validation: 'retention', helpKey: 'commonTasks.params.olderThan.unsentMailsHelp' },
  ],
  doc: calendarWebadminDoc('purging-the-unsent-mails-past-their-retention'),
  allowanceCheck: { verb: 'POST', pattern: '/unsentMails?action=purge' },
  risk: 'destructive',
  consequenceKey: 'confirm.consequence.purgeUnsentMails',
  typeToConfirmKey: 'confirm.deleteWord',
};
