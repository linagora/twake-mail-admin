import { Link, useLocation } from "react-router";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import Header from "@/components/custom/header";

/** The page of an address no route of the console matches: say so, and offer the way home. */
export default function NotFoundPage() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <div className="p-4">
      <Header headerTitle={t("notFound.title")} />
      <div role="alert" className="mt-4 flex gap-2 items-start border-l-4 border-amber-500 bg-amber-50 text-amber-900 p-3 text-sm">
        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="[overflow-wrap:anywhere]">{t("notFound.missing", { path: pathname })}</p>
          <p>
            <Link to="/health-check" className="text-blue-600 hover:underline">{t("notFound.back")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
