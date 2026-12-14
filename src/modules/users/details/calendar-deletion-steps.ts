import { DeletionStep } from "../components/delete-user-data-form";

const step = (name: string, description: string): DeletionStep => ({
  name,
  descriptionKey: `deleteUserDataForm.calendarSteps.${description}`,
});

/**
 * The steps the Twake Calendar side service runs to delete a user's data, in their order of
 * execution. They are only suggested: an older side service lacks some of them and a newer one
 * may add others, so any typed step is sent as-is.
 */
export const CALENDAR_DELETION_STEPS: readonly DeletionStep[] = [
  step("DavCalendarDeletionTaskStep", "calendars"),
  step("DavContactDeletionTaskStep", "contacts"),
  step("DavDomainMemberDeletionTaskStep", "domainMembers"),
  step("DavSyncChangeLogDeletionTaskStep", "syncChangeLogs"),
  step("CalendarSearchDeletionTaskStep", "search"),
  step("BookingLinkDeletionTaskStep", "bookingLinks"),
  step("UserConfigurationDeletionTaskStep", "userSettings"),
  step("SecretLinkDeletionTaskStep", "secretLinks"),
  step("UnsentMailDeletionTaskStep", "unsentMails"),
  step("OpenPaaSUserDeletionTaskStep", "user"),
];
