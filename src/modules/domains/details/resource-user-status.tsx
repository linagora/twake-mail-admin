import { useTranslation } from "react-i18next";
import type { UserExistsStatus } from "@/hooks/use-check-user-exists";

interface Props {
  status: UserExistsStatus;
  // The side service refuses a creator or an administrator of another domain than the resource's (400)
  ofOtherDomain: boolean;
  domain: string;
}

/** The status of a user typed as creator or administrator of a calendar resource. */
export default function ResourceUserStatus({ status, ofOtherDomain, domain }: Props) {
  const { t } = useTranslation();
  if (ofOtherDomain) return <span className="text-red-600">{t("domains.calendarResources.otherDomain", { domain })}</span>;
  switch (status) {
    case "idle":
      // Nothing typed yet: no status to show
      return null;
    case "checking":
      return <span className="text-gray-400">{t("common.checking")}</span>;
    case "exists":
      return <span className="text-green-700">{t("common.userExists")}</span>;
    case "not_found":
      return <span className="text-orange-600">{t("common.userNotFound")}</span>;
    case "invalid":
      return <span className="text-red-600">{t("common.invalidUsername")}</span>;
  }
}
