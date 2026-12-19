import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { setTeamAddressBookPublicRight } from "../api-client";
import { TeamAddressBook } from "../types";
import { PUBLIC_READ, isPublicAddressBook } from "@/modules/users/details/address-book-visibility";
import { useToast } from "@/hooks/use-toast";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { teamAddressBookId, teamAddressBookName } from "./team-address-book";

const LABELS = "domains.teamAddressBooks.publicRight";
const PRIVATE = "";

/**
 * Publishes a team address book to the authenticated users of its domain, or makes it private
 * again: unpublishing removes their subscriptions and keeps the members. The ACL of the book
 * tells its current visibility, selected up front.
 */
export default function TeamAddressBookVisibility({ domain, addressBook, onSaved, onClose }: {
  domain: string;
  addressBook: TeamAddressBook;
  onSaved: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const id = teamAddressBookId(addressBook);
  const current = isPublicAddressBook(addressBook) ? PUBLIC_READ : PRIVATE;
  const [value, setValue] = useState(current);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (value === current) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await setTeamAddressBookPublicRight(domain, id, value);
      toast({ title: t(`${LABELS}.updated`) });
      await onSaved();
    } catch (err) {
      toast({ title: t(`${LABELS}.errorUpdate`), description: <ErrorDisplayer error={err} /> });
    } finally {
      setSaving(false);
    }
  };

  const option = (optionValue: string, key: "private" | "public") => (
    <label className="flex items-start gap-2 p-2 rounded-md hover:bg-gray-50 cursor-pointer">
      <input
        type="radio"
        name={`team-address-book-public-right-${id}`}
        className="mt-1"
        checked={value === optionValue}
        onChange={() => setValue(optionValue)}
      />
      <div>
        <p className="text-sm font-medium">{t(`${LABELS}.${key}`)}</p>
        <p className="text-xs text-gray-400">{t(`${LABELS}.${key}Desc`, { domain })}</p>
      </div>
    </label>
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${LABELS}.title`)} — {teamAddressBookName(addressBook)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {option(PRIVATE, "private")}
          {option(PUBLIC_READ, "public")}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={onClose}>{t("common.cancel")}</Button>
            <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
              {t("common.save")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
