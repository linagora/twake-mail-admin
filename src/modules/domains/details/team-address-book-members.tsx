import { useId, useState } from "react";
import { Loader2, Minus, Plus, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { updateTeamAddressBookMembers } from "../api-client";
import { TeamAddressBook } from "../types";
import { ADDRESS_BOOK_RIGHTS, AddressBookRight, SHARE_ACCESS_NO_ACCESS, rightToShareAccess } from "@/modules/users/details/address-book-share-access";
import { CurrentSharee } from "@/modules/users/details/address-book-sharees";
import { AddressBookShareEntry } from "@/modules/users/types";
import { isOfOtherDomain, useCheckUserExists } from "@/hooks/use-check-user-exists";
import { useToast } from "@/hooks/use-toast";
import DialogErrorAlert from "@/components/custom/dialog-error-alert";
import { StagedChangesNotice, blocksSave, useDiscardGuard } from "@/components/custom/staged-changes";
import UserSuggestInput from "@/components/custom/user-suggest-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { teamAddressBookId, teamAddressBookName } from "./team-address-book";

const LABELS = "domains.teamAddressBooks.members";

interface Addition {
  email: string;
  right: AddressBookRight;
}

const shareEntry = (href: string, access: number): AddressBookShareEntry => ({ "dav:href": href, "dav:share-access": access });

/**
 * The members of a team address book, with their right. Changes are staged, then sent at once:
 * the server applies them incrementally, and refuses (400) a member who is no user of the
 * book's domain, the dialog then keeping the staged changes.
 */
export default function TeamAddressBookMembers({ domain, addressBook, members, canManage, onSaved, onClose }: {
  domain: string;
  addressBook: TeamAddressBook;
  members: CurrentSharee[];
  canManage: boolean;
  onSaved: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rightHintId = useId();
  const { toast } = useToast();

  const [removals, setRemovals] = useState<Set<string>>(new Set());
  const [changes, setChanges] = useState<Record<string, AddressBookRight>>({});
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [newRight, setNewRight] = useState<AddressBookRight>("read");
  const [saving, setSaving] = useState(false);
  const [applyError, setApplyError] = useState<unknown>(null);

  const status = useCheckUserExists(newEmail);
  const trimmedEmail = newEmail.trim();
  const otherDomain = isOfOtherDomain(trimmedEmail, domain);
  const isDuplicate =
    members.some((m) => m.email === trimmedEmail && !(m.href && removals.has(m.href))) ||
    additions.some((a) => a.email === trimmedEmail);
  const canAdd = canManage && status === "exists" && !otherDomain && !isDuplicate;

  const toggleRemoval = (href: string) => {
    setRemovals((prev) => {
      const next = new Set(prev);
      if (next.has(href)) next.delete(href);
      else next.add(href);
      return next;
    });
  };

  const changeRight = (href: string, member: CurrentSharee, right: AddressBookRight) => {
    setChanges((prev) => {
      const others = Object.fromEntries(Object.entries(prev).filter(([changedHref]) => changedHref !== href));
      return right === member.right ? others : { ...others, [href]: right };
    });
  };

  const changedHrefs = Object.keys(changes).filter((href) => !removals.has(href));
  // An address typed but not added is added on Apply when valid, and blocks Apply otherwise
  const pending: Addition[] = canAdd ? [{ email: trimmedEmail, right: newRight }] : [];
  const stagedCount = additions.length + removals.size + changedHrefs.length;
  const blocking = blocksSave(newEmail, canAdd);
  const requestClose = useDiscardGuard(stagedCount + pending.length, onClose);

  const handleStageAdd = () => {
    if (!canAdd) return;
    setAdditions((prev) => [...prev, { email: trimmedEmail, right: newRight }]);
    setNewEmail("");
    setNewRight("read");
  };

  const sharees = (): AddressBookShareEntry[] => [
    ...[...additions, ...pending].map((a) => shareEntry(`mailto:${a.email}`, rightToShareAccess(a.right))),
    ...changedHrefs.map((href) => shareEntry(href, rightToShareAccess(changes[href]))),
    ...[...removals].map((href) => shareEntry(href, SHARE_ACCESS_NO_ACCESS)),
  ];

  const handleApply = async () => {
    const update = sharees();
    if (update.length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    setApplyError(null);
    try {
      await updateTeamAddressBookMembers(domain, teamAddressBookId(addressBook), update);
      toast({ title: t(`${LABELS}.updated`) });
      await onSaved();
    } catch (err) {
      setApplyError(err);
    } finally {
      setSaving(false);
    }
  };

  const rightOptions = ADDRESS_BOOK_RIGHTS.map((r) => (
    <option key={r} value={r} title={t(`${LABELS}.rightHints.${r}`)}>{t(`${LABELS}.rights.${r}`)}</option>
  ));

  return (
    <Dialog open onOpenChange={(v) => { if (!v) void requestClose(); }}>
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t(`${LABELS}.title`)} — {teamAddressBookName(addressBook)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            {members.length === 0 && additions.length === 0 && (
              <p className="text-sm text-gray-500">{t(`${LABELS}.empty`)}</p>
            )}
            {members.map((member) => {
              const { href } = member;
              if (!href) return <UnresolvedMemberRow key={member.label} member={member} />;
              const removed = removals.has(href);
              const changed = href in changes;
              return (
                <div key={href} className="flex items-center gap-2 py-1">
                  <span className={`flex-1 text-sm truncate ${removed ? "line-through text-gray-400" : ""}`}>{member.label}</span>
                  <select
                    value={changes[href] ?? member.right ?? "read"}
                    aria-label={t(`${LABELS}.rightOf`, { email: member.email })}
                    disabled={removed || !canManage}
                    onChange={(e) => changeRight(href, member, e.target.value as AddressBookRight)}
                    className={`px-2 py-1 border rounded-md text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500 disabled:opacity-50 ${changed ? "border-blue-400 text-blue-700" : ""}`}
                  >
                    {rightOptions}
                  </select>
                  {canManage && (
                    <button
                      onClick={() => toggleRemoval(href)}
                      className="p-1.5 rounded-md hover:bg-gray-200 transition"
                      title={removed ? t(`${LABELS}.undoRemove`) : t(`${LABELS}.remove`)}
                      aria-label={removed
                        ? t(`${LABELS}.undoRemoveMember`, { email: member.email })
                        : t(`${LABELS}.removeMember`, { email: member.email })}
                    >
                      {removed ? <Plus className="w-3.5 h-3.5 text-gray-500" /> : <Minus className="w-3.5 h-3.5 text-red-600" />}
                    </button>
                  )}
                </div>
              );
            })}
            {additions.map((addition, index) => (
              <div key={`add-${addition.email}-${index}`} className="flex items-center gap-2 py-1">
                <span className="flex-1 text-sm truncate text-green-700">{addition.email}</span>
                <span className="text-xs text-gray-500 w-28 text-right">{t(`${LABELS}.rights.${addition.right}`)}</span>
                <button
                  onClick={() => setAdditions((prev) => prev.filter((_, i) => i !== index))}
                  className="p-1.5 rounded-md hover:bg-gray-200 transition"
                  title={t(`${LABELS}.remove`)}
                  aria-label={t(`${LABELS}.removeMember`, { email: addition.email })}
                >
                  <Minus className="w-3.5 h-3.5 text-red-600" />
                </button>
              </div>
            ))}
          </div>

          {canManage && (
            <div className="border-t pt-3 space-y-2">
              {/* flex-wrap and min-w-0: on a phone the select and the + button move under the address */}
              <div className="flex flex-wrap gap-2">
                <UserSuggestInput
                  value={newEmail}
                  onValueChange={setNewEmail}
                  domain={domain}
                  onKeyDown={(e) => e.key === "Enter" && handleStageAdd()}
                  placeholder={t(`${LABELS}.placeholder`, { domain })}
                  aria-label={t(`${LABELS}.email`)}
                  className="w-full px-3 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  wrapperClassName="flex-1 basis-48 min-w-0"
                />
                <select
                  value={newRight}
                  aria-label={t(`${LABELS}.right`)}
                  aria-describedby={rightHintId}
                  onChange={(e) => setNewRight(e.target.value as AddressBookRight)}
                  className="max-w-full px-2 py-2 border rounded-md text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  {rightOptions}
                </select>
                <Button size="sm" onClick={handleStageAdd} disabled={!canAdd} aria-label={t(`${LABELS}.add`)}>
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p id={rightHintId} className="text-xs text-muted-foreground">{t(`${LABELS}.rightHints.${newRight}`)}</p>
              <NewMemberStatus email={trimmedEmail} status={status} otherDomain={otherDomain} duplicate={isDuplicate} domain={domain} />
              <StagedChangesNotice count={stagedCount} blocking={blocking} />
            </div>
          )}

          {applyError != null && <DialogErrorAlert title={t(`${LABELS}.errorUpdate`)} error={applyError} />}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => void requestClose()}>{t("common.cancel")}</Button>
            {canManage && (
              <Button size="sm" onClick={() => void handleApply()} disabled={saving || blocking || (stagedCount === 0 && pending.length === 0)}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
                {t(`${LABELS}.apply`)}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// What the typed address is: a user of another domain is warned about, the server refusing it
function NewMemberStatus({ email, status, otherDomain, duplicate, domain }: {
  email: string;
  status: ReturnType<typeof useCheckUserExists>;
  otherDomain: boolean;
  duplicate: boolean;
  domain: string;
}) {
  const { t } = useTranslation();
  const message = (): { text: string; className: string } | null => {
    if (!email) return null;
    if (status === "invalid") return { text: t("common.invalidUsername"), className: "text-red-600" };
    if (otherDomain) return { text: t(`${LABELS}.otherDomain`, { domain }), className: "text-red-600" };
    if (status === "checking") return { text: t("common.checking"), className: "text-gray-400" };
    if (status === "not_found") return { text: t("common.userNotFound"), className: "text-orange-500" };
    if (status !== "exists") return null;
    return duplicate
      ? { text: t(`${LABELS}.alreadyMember`), className: "text-orange-500" }
      : { text: t("common.userExists"), className: "text-green-600" };
  };
  const shown = message();
  return (
    <div className="min-h-4">
      {shown && <span className={`text-xs ${shown.className}`}>{shown.text}</span>}
    </div>
  );
}

// A member whose e-mail is unknown cannot be addressed by the DAV server, which only resolves
// `mailto:` sharees: listed, but not changed here.
function UnresolvedMemberRow({ member }: { member: CurrentSharee }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 py-1" title={t(`${LABELS}.unresolved`)}>
      <span className="flex-1 text-sm truncate text-gray-500">{member.label}</span>
      <span className="text-xs text-gray-500 w-28 text-right">{member.right ? t(`${LABELS}.rights.${member.right}`) : ""}</span>
    </div>
  );
}
