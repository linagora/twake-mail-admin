import { useTranslation } from "react-i18next";
import { UserExistsStatus } from "@/hooks/use-check-user-exists";

// What the typed account is, as the line under the field says it
export type AccountState = UserExistsStatus | "registered";

const ACCOUNT_LINES: Partial<Record<AccountState, { key: string; className: string }>> = {
  checking: { key: "common.checking", className: "text-gray-400" },
  registered: { key: "registeredUsers.alreadyRegistered", className: "text-orange-600" },
  exists: { key: "common.userExists", className: "text-green-700" },
  not_found: { key: "common.userNotFound", className: "text-orange-600" },
  invalid: { key: "common.invalidUsername", className: "text-red-600" },
};

/** The existence hint under the e-mail field of the Register and Edit registered user dialogs. */
export function AccountLine({ state }: { state: AccountState }) {
  const { t } = useTranslation();
  const line = ACCOUNT_LINES[state];
  // Reserved height: the status appearing does not move the fields below
  return <p className="h-4 mt-1 text-xs">{line && <span className={line.className}>{t(line.key)}</span>}</p>;
}
