import { TaskStep } from "../components/task-step-suggestions";

const deletionStep = (name: string, description: string): TaskStep => ({
  name,
  descriptionKey: `deleteUserDataForm.mailSteps.${description}`,
});

const renameStep = (name: string, description: string): TaskStep => ({
  name,
  descriptionKey: `renameUserForm.steps.${description}`,
});

/**
 * The steps James and TMail document for deleting a user's mail data. They are only suggested:
 * an older backend lacks some of them and a newer one may add others, so any typed step is sent as-is.
 */
export const MAIL_DELETION_STEPS: readonly TaskStep[] = [
  deletionStep("RecipientRewriteTableUserDeletionTaskStep", "mappings"),
  deletionStep("FilterUserDeletionTaskStep", "filters"),
  deletionStep("DelegationUserDeletionTaskStep", "delegations"),
  deletionStep("MailboxUserDeletionTaskStep", "mailboxes"),
  deletionStep("WebPushUserDeletionTaskStep", "webPush"),
  deletionStep("IdentityUserDeletionTaskStep", "identities"),
  deletionStep("VacationUserDeletionTaskStep", "vacation"),
  deletionStep("SieveUserDeletionTaskStep", "sieve"),
  deletionStep("ContactUserDataDeletionTaskStep", "contacts"),
  deletionStep("PGPKeysUserDeletionTaskStep", "pgpKeys"),
  deletionStep("FirebaseSubscriptionUserDeletionTaskStep", "firebase"),
  deletionStep("LabelUserDeletionTaskStep", "labels"),
  deletionStep("JmapSettingsUserDeletionTaskStep", "jmapSettings"),
  deletionStep("PublicAssetDeletionTaskStep", "publicAssets"),
];

/**
 * The steps James and TMail document for renaming a user. Only suggested, as the deletion steps.
 */
export const MAIL_USERNAME_CHANGE_STEPS: readonly TaskStep[] = [
  renameStep("ForwardUsernameChangeTaskStep", "forwards"),
  renameStep("FilterUsernameChangeTaskStep", "filters"),
  renameStep("DelegationUsernameChangeTaskStep", "delegations"),
  renameStep("MailboxUsernameChangeTaskStep", "mailboxes"),
  renameStep("ACLUsernameChangeTaskStep", "acls"),
  renameStep("QuotaUsernameChangeTaskStep", "quota"),
  renameStep("SieveUsernameChangeTaskStep", "sieve"),
  renameStep("ContactUsernameChangeTaskStep", "contacts"),
  renameStep("PGPKeysUsernameChangeTaskStep", "pgpKeys"),
  renameStep("LabelUsernameChangeTaskStep", "labels"),
  renameStep("JmapSettingsUsernameChangeTaskStep", "jmapSettings"),
  renameStep("RateLimitingUsernameChangeTaskStep", "rateLimits"),
  renameStep("SaaSAccountUsernameChangeTaskStep", "saasAccount"),
];
