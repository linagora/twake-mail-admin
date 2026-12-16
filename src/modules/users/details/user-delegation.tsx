import { useCallback, useMemo, useState } from "react";
import UserLink from "@/components/custom/user-link";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import { getDelegatedUsers, addDelegatedUser, removeDelegatedUser } from "../api-client";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import { useCheckUserExists, UserExistsStatus } from "@/hooks/use-check-user-exists";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import FormDialog, { FIELD_CLASS } from "@/components/custom/form-dialog";
import UserSuggestInput from "@/components/custom/user-suggest-input";
import ReservedHint from "@/components/custom/reserved-hint";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DelegatedUser, SendMode, findDelegatedUser, isOtherDomain, isRestrictedOnBehalf, sameAddress, supportsSendMode,
} from "./delegated-users";

interface Props {
  username: string;
}

const SEND_MODES: SendMode[] = ["sendAs", "onBehalf"];

/** What the "Add delegated user" modal makes of the typed user and the chosen send mode. */
function useAddRequest(username: string, delegated: DelegatedUser[], newUser: string, sendMode: SendMode) {
  const userStatus = useCheckUserExists(newUser);
  const typedUser = newUser.trim();
  const canChooseMode = supportsSendMode(delegated);
  const existing = findDelegatedUser(delegated, typedUser);
  const isSelfDelegation = !!typedUser && sameAddress(typedUser, username);
  // WebAdmin answers 200 to an existing delegation too: only a change of mode is worth sending
  const isModeUpdate = !!existing?.sendMode && canChooseMode && existing.sendMode !== sendMode;
  const isAlreadyDelegated = !!existing && !isModeUpdate;
  // The server refuses to restrict a user that does not exist
  const isUnknownOnBehalf = canChooseMode && !existing && userStatus === "not_found" && sendMode === "onBehalf";
  const isRefused = isSelfDelegation || isAlreadyDelegated || isUnknownOnBehalf;
  const canSubmit = !!typedUser && !isRefused && userStatus !== "checking" && userStatus !== "invalid";
  return {
    typedUser, userStatus, canChooseMode, existing, isSelfDelegation, isModeUpdate, isAlreadyDelegated,
    isUnknownOnBehalf, canSubmit,
    showUserStatus: !!typedUser && !existing && !isSelfDelegation,
    isOtherDomain: !!typedUser && !existing && !isSelfDelegation && isOtherDomain(username, typedUser),
  };
}

type AddRequest = ReturnType<typeof useAddRequest>;

function UserStatusHint({ status }: { status: UserExistsStatus }) {
  const { t } = useTranslation();
  if (status === "checking") return <span className="text-gray-400">{t("common.checking")}</span>;
  if (status === "exists") return <span className="text-green-700">{t("common.userExists")}</span>;
  if (status === "not_found") return <span className="text-orange-600">{t("common.userNotFound")}</span>;
  if (status === "invalid") return <span className="text-red-600">{t("common.invalidUsername")}</span>;
  return null;
}

function AddRequestHints({ request, username }: { request: AddRequest; username: string }) {
  const { t } = useTranslation();
  const delegatedUser = request.typedUser;
  return (
    <>
      {/* Reserved height: the status appearing does not resize the modal */}
      <p className="min-h-4 mt-1 text-xs">
        {request.isSelfDelegation && <span className="text-red-600">{t("users.delegation.selfDelegation")}</span>}
        {request.isAlreadyDelegated && (
          <span className="text-red-600">
            {t(request.existing?.sendMode && request.canChooseMode ? "users.delegation.alreadyDelegatedSameMode" : "users.delegation.alreadyDelegated", { delegatedUser, username })}
          </span>
        )}
        {request.isModeUpdate && (
          <span className="text-orange-600">{t("users.delegation.modeUpdate", { delegatedUser, username })}</span>
        )}
        {request.showUserStatus && <UserStatusHint status={request.userStatus} />}
      </p>
      {request.canChooseMode && (
        <ReservedHint
          show={request.isUnknownOnBehalf}
          text={t("users.delegation.unknownUserOnBehalf", { username })}
          className="text-red-600"
        />
      )}
      <ReservedHint show={request.isOtherDomain} text={t("users.delegation.otherDomain")} className="text-orange-600" />
    </>
  );
}

function SendModeOption({ username, sendMode, onChange }: { username: string; sendMode: SendMode; onChange: (mode: SendMode) => void }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <Checkbox
          id="add-delegated-user-send-as"
          checked={sendMode === "sendAs"}
          onCheckedChange={(checked) => onChange(checked === true ? "sendAs" : "onBehalf")}
        />
        <label htmlFor="add-delegated-user-send-as" className="text-sm cursor-pointer select-none [overflow-wrap:anywhere]">
          {t("users.delegation.canSendAs", { username })}
        </label>
      </div>
      <p className="mt-1 text-xs text-gray-500 [overflow-wrap:anywhere]">{t("users.delegation.canSendAsHint", { username })}</p>
    </div>
  );
}

function SendModeControl({ user, canChange, onChange }: { user: DelegatedUser; canChange: boolean; onChange: (mode: SendMode) => void }) {
  const { t } = useTranslation();
  if (!user.sendMode) return null;
  if (!canChange) {
    return (
      <span className="shrink-0 px-2 py-0.5 rounded-full border text-xs text-gray-700">
        {t(`users.delegation.sendModes.${user.sendMode}`)}
      </span>
    );
  }
  return (
    <select
      value={user.sendMode}
      aria-label={t("users.delegation.sendModeOf", { item: user.username })}
      onChange={(e) => onChange(e.target.value as SendMode)}
      className="shrink-0 px-2 py-1 border rounded-md text-xs bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
    >
      {SEND_MODES.map((mode) => (
        <option key={mode} value={mode}>{t(`users.delegation.sendModes.${mode}`)}</option>
      ))}
    </select>
  );
}

export default function UserDelegation({ username }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canView = useIsAllowed("GET", "/users/{username}/authorizedUsers");
  const canAdd = useIsAllowed("PUT", "/users/{username}/authorizedUsers/{authorizedUser}");
  const canRemove = useIsAllowed("DELETE", "/users/{username}/authorizedUsers/{authorizedUser}");

  const fetchDelegated = useCallback(() => getDelegatedUsers(username), [username]);
  const {
    data: delegated,
    isLoading,
    error,
    refresh,
  } = useFetchData<DelegatedUser[]>(canView ? fetchDelegated : null);

  const [open, setOpen, openContentId] = useSectionOpen("delegation");
  const [newUser, setNewUser] = useState("");
  // Matches the server default: a new delegated user sends as the user
  const [newSendMode, setNewSendMode] = useState<SendMode>("sendAs");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const request = useAddRequest(username, delegated ?? [], newUser, newSendMode);

  const sorted = useMemo(() => {
    if (!delegated) return [];
    return [...delegated].sort((a, b) => a.username.localeCompare(b.username));
  }, [delegated]);

  if (!canView) return null;

  const confirmUnknownUser = (user: string) =>
    confirm({
      header: t("users.delegation.unknownUserTitle"),
      message: t("users.delegation.unknownUserConfirm", { delegatedUser: user }),
    });

  // Only an explicit restriction is sent: an older server keeps working with the default
  const requestedSendMode = (): SendMode | undefined =>
    request.canChooseMode && (newSendMode === "onBehalf" || request.isModeUpdate) ? newSendMode : undefined;

  // A server predating the restriction ignores `sendAs=false` yet answers 200: the list is read back
  const isRestrictionIgnored = async (delegatedUser: string, sendMode: SendMode | undefined) =>
    sendMode === "onBehalf" && !isRestrictedOnBehalf(await getDelegatedUsers(username), delegatedUser);

  // The delegated user can send as the user: the operator is told so and may remove the delegation
  const offerToRemoveUnrestricted = async (delegatedUser: string) => {
    const confirmed = await confirm({
      header: t("users.delegation.restrictionIgnoredTitle"),
      destructive: true,
      confirmLabel: t("common.remove"),
      message: t("users.delegation.restrictionIgnored", { delegatedUser, username }),
    });
    if (!confirmed) return;
    await removeDelegatedUser(username, delegatedUser);
    toast({ title: t("users.delegation.removed") });
  };

  // A refusal throws: the modal shows it and keeps the typed user
  const handleAdd = async () => {
    const user = request.typedUser;
    if (request.showUserStatus && request.userStatus === "not_found" && !(await confirmUnknownUser(user))) {
      // Declined: the modal stays open with the typed values
      return false;
    }
    const sendMode = requestedSendMode();
    await addDelegatedUser(username, user, sendMode);
    if (await isRestrictionIgnored(user, sendMode)) {
      await offerToRemoveUnrestricted(user);
    } else {
      toast({ title: t(request.isModeUpdate ? "users.delegation.sendModeUpdated" : "users.delegation.added") });
    }
    setNewUser("");
    await refresh();
  };

  const openAddDialog = () => {
    setOpen(true);
    setNewUser("");
    setNewSendMode("sendAs");
    setShowAddDialog(true);
  };

  const closeAddDialog = () => setShowAddDialog(false);

  const handleSendModeChange = async (delegatedUser: string, sendMode: SendMode) => {
    try {
      await addDelegatedUser(username, delegatedUser, sendMode);
      if (await isRestrictionIgnored(delegatedUser, sendMode)) {
        await offerToRemoveUnrestricted(delegatedUser);
      } else {
        toast({ title: t("users.delegation.sendModeUpdated") });
      }
      await refresh();
    } catch (err) {
      toast({
        title: t("users.delegation.errorUpdating"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const removeMessage = (user: DelegatedUser) => {
    const message = t("users.delegation.removeConfirm", { delegatedUser: user.username, username });
    return user.sendMode === "onBehalf"
      ? `${message} ${t("users.delegation.removeLiftsRestriction", { delegatedUser: user.username, username })}`
      : message;
  };

  const handleRemove = async (user: DelegatedUser) => {
    const confirmed = await confirm({
      header: t("users.delegation.removeTitle"),
      destructive: true,
      confirmLabel: t("common.remove"),
      message: removeMessage(user),
    });
    if (!confirmed) return;
    try {
      await removeDelegatedUser(username, user.username);
      toast({ title: t("users.delegation.removed") });
      await refresh();
    } catch (err) {
      toast({
        title: t("users.delegation.errorRemoving"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t("users.delegation.title")}
          {delegated && (
            <span className="text-sm font-normal text-gray-500">
              ({delegated.length})
            </span>
          )}
        </SectionToggle>
        {canAdd && (
          <button
            type="button"
            onClick={openAddDialog}
            className="p-1 rounded-md hover:bg-gray-200 transition"
            title={t("users.delegation.addTooltip")}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      <FormDialog
        open={showAddDialog}
        onClose={closeAddDialog}
        title={t("users.delegation.addTooltip")}
        submitLabel={t(request.isModeUpdate ? "users.delegation.update" : "common.add")}
        submitDisabled={!request.canSubmit}
        onSubmit={handleAdd}
      >
        <div>
          <div>
            <label htmlFor="add-delegated-user" className="text-sm font-medium">{t("users.delegation.fieldLabel")}</label>
            <UserSuggestInput
              autoFocus
              value={newUser}
              onValueChange={setNewUser}
              id="add-delegated-user"
              placeholder={t("users.delegation.placeholder")}
              className={FIELD_CLASS}
            />
          </div>
          <AddRequestHints request={request} username={username} />
          {request.canChooseMode && (
            <SendModeOption username={username} sendMode={newSendMode} onChange={setNewSendMode} />
          )}
        </div>
      </FormDialog>

      {open && (
        <div id={openContentId} className="mt-2">
          <p className="text-sm text-gray-500 mb-2 [overflow-wrap:anywhere]">{t("users.delegation.description", { username })}</p>
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
              <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
            </div>
          )}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}

          {delegated && (
            <div>
              {sorted.map((user, index) => (
                <div
                  key={user.username}
                  className="space-y-1 p-4 bg-gray-50 rounded-2 my-2 flex justify-between items-center gap-2 transition-colors hover:bg-gray-100"
                >
                  <h4 className="min-w-0 text-sm font-medium leading-none break-all">
                    <span className="text-gray-500 mr-2">{index + 1}/</span>{" "}
                    <UserLink address={user.username} />
                  </h4>
                  <div className="flex shrink-0 items-center gap-2">
                    <SendModeControl
                      user={user}
                      canChange={canAdd}
                      onChange={(mode) => handleSendModeChange(user.username, mode)}
                    />
                    {canRemove && (
                      <button
                        onClick={() => handleRemove(user)}
                        className="shrink-0 p-2 rounded-md hover:bg-gray-200"
                        title={t("users.delegation.removeTooltip")}
                        aria-label={t("users.delegation.removeNamed", { item: user.username })}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {delegated.length === 0 && (
                <p className="mt-2 text-sm text-gray-500">{t("users.delegation.empty")}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
