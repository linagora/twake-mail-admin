import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { RefreshCw, Trash2, Download, Search, Send, Eraser } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useToast } from "@/hooks/use-toast";
import { useTaskCreatedToast } from "@/hooks/use-task-created-toast";
import { useConfirm } from "@/hooks/use-confirm";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { PaginationControls } from "@/components/custom/pagination-controls";
import {
  getUnsentMailIds,
  getUnsentMail,
  deleteUnsentMail,
  deleteAllUnsentMails,
  resendAllUnsentMails,
  resendUnsentMail,
  downloadUnsentMail,
  isUnsentMailGone,
  purgeUnsentMails,
} from "./api-client";
import { bulkSelection, matchesFilters } from "./filters";
import type { UnsentMailId, UnsentMail } from "./types";
import { currentLocale } from "@/i18n/locale";
import EmptyState from "@/components/custom/empty-state";
import TaskRow from "@/components/custom/task-row";
import { resendUnsentMailLabel, taskTypeLabel } from "@/modules/tasks/task-summary";
import ConfirmTaskContent from "@/modules/common-tasks/components/confirm-task-content";
import { defaultCommand } from "@/modules/common-tasks/components/command-preview";
import type { TaskParam } from "@/modules/common-tasks/types";
import { calendarWebadminDoc } from "@/lib/calendar-docs";

const PAGE_SIZE = 50;
const BULK_HINT_ID = "unsent-mails-bulk-hint";

// The purge of the mails past their retention: never with the sender, recipient or limit of the page
const PURGE_TASK_TYPE = "purge-unsent-mails";
const PURGE_COMMAND = `curl -XPOST "/unsentMails?action=purge"`;
const PURGE_PARAMS: TaskParam[] = [
  { key: "olderThan", defaultValue: "30d", type: "input", validation: "retention", helpKey: "unsentMails.purgeOlderThanHelp" },
];
const PURGE_DOC = calendarWebadminDoc("purging-the-unsent-mails-past-their-retention");

export default function UnsentMailsList() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const toastTaskCreated = useTaskCreatedToast();
  const confirm = useConfirm();

  // Both bulk actions are the very same route, so they share a single gate.
  const canRunBulkTask = useIsAllowed("POST", "/unsentMails");
  // Granted apart from the selective deletion: it only removes the mails past their retention
  const canPurge = useIsAllowed("POST", "/unsentMails?action=purge");
  const canResendOne = useIsAllowed("POST", "/unsentMails/{id}");
  const canDelete = useIsAllowed("DELETE", "/unsentMails/{id}");
  // A profile may grant the mail as JSON only: the proxy would then answer the download with JSON
  const canDownload = useIsAllowed("GET", "/unsentMails/{id}", "message/rfc822");

  const fetchIds = useCallback(() => getUnsentMailIds(), []);
  const { data: ids, isLoading, error, refresh } =
    useFetchData<UnsentMailId[]>(fetchIds);

  const [mails, setMails] = useState<Record<string, UnsentMail>>({});
  const [senderFilter, setSenderFilter] = useState("");
  const [recipientFilter, setRecipientFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!ids) return;
    const active = ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    active.forEach(async ({ id }) => {
      if (mails[id]) return;
      try {
        const detail = await getUnsentMail(id);
        setMails((prev) => ({ ...prev, [id]: detail }));
      } catch {
        // mail may have been deleted or resent since the list was fetched
      }
    });
  }, [ids, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const isFiltering = Boolean(senderFilter.trim() || recipientFilter.trim());

  const filtered = useMemo(() => {
    if (!ids) return [];
    return ids.filter(({ id }) => {
      const mail = mails[id];
      return mail ? matchesFilters(mail, senderFilter, recipientFilter) : !isFiltering;
    });
  }, [ids, mails, senderFilter, recipientFilter, isFiltering]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  // The bulk tasks are filtered server side by the very same criteria the page
  // exposes, so that "all" never means more than what the admin is looking at.
  // WebAdmin only selects by complete address: a partial filter disables them.
  const selection = useMemo(
    () => bulkSelection(senderFilter, recipientFilter),
    [senderFilter, recipientFilter]
  );

  const selectionSummary = useMemo(
    () =>
      [
        selection?.sender ? `${t("unsentMails.sender")}: ${selection.sender}` : null,
        selection?.recipient
          ? `${t("unsentMails.recipient")}: ${selection.recipient}`
          : null,
      ]
        .filter(Boolean)
        .join(", "),
    [selection, t]
  );


  const handleResendAll = async () => {
    if (!selection) return;
    const confirmed = await confirm({
      header: t("unsentMails.resendAllTitle"),
      message: selectionSummary
        ? t("unsentMails.resendAllFilteredConfirm", { filters: selectionSummary })
        : t("unsentMails.resendAllConfirm"),
    });
    if (!confirmed) return;
    try {
      const { taskId } = await resendAllUnsentMails(selection);
      toastTaskCreated(taskId, t("unsentMails.taskSubmitted"), taskTypeLabel(t, "resend-unsent-mails"));
    } catch (err) {
      toast({
        title: t("unsentMails.errorResending"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const handleDeleteAll = async () => {
    if (!selection) return;
    const confirmed = await confirm({
      header: t("unsentMails.deleteAllTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: selectionSummary
        ? t("unsentMails.deleteAllFilteredConfirm", { filters: selectionSummary })
        : t("unsentMails.deleteAllConfirm"),
    });
    if (!confirmed) return;
    try {
      const { taskId } = await deleteAllUnsentMails(selection);
      toastTaskCreated(taskId, t("unsentMails.deleteTaskSubmitted"), taskTypeLabel(t, "delete-unsent-mails"));
    } catch (err) {
      toast({
        title: t("unsentMails.errorDeleting"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const handlePurge = async () => {
    let olderThan = String(PURGE_PARAMS[0].defaultValue);
    await confirm({
      header: t("unsentMails.purgeTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      consequence: t("unsentMails.purgeConsequence"),
      message: (
        <ConfirmTaskContent
          message={<p>{t("unsentMails.purgeDesc")}</p>}
          command={PURGE_COMMAND}
          params={PURGE_PARAMS}
          getParamValues={(key, value) => {
            if (key === "olderThan") olderThan = String(value);
          }}
        />
      ),
      action: async () => {
        const { taskId } = await purgeUnsentMails(olderThan);
        toastTaskCreated(taskId, t("unsentMails.purgeTaskSubmitted"), taskTypeLabel(t, PURGE_TASK_TYPE), () => refresh());
      },
    });
  };

  const handleResendOne = async (id: string, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const confirmed = await confirm({
      header: t("unsentMails.resendTitle"),
      message: t("unsentMails.resendConfirm", { id }),
    });
    if (!confirmed) return;
    try {
      const { taskId } = await resendUnsentMail(id);
      toastTaskCreated(taskId, t("unsentMails.taskSubmitted"), resendUnsentMailLabel(t));
      refresh();
    } catch (err) {
      if (isUnsentMailGone(err)) {
        toast({ title: t("unsentMails.mailGone") });
        forgetMail(id);
        return;
      }
      toast({
        title: t("unsentMails.errorResending"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const forgetMail = (id: string) => {
    setMails((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    refresh();
  };

  const handleDelete = async (id: string, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const confirmed = await confirm({
      header: t("unsentMails.deleteTitle"),
      destructive: true,
      confirmLabel: t("common.delete"),
      message: t("unsentMails.deleteConfirm", { id }),
    });
    if (!confirmed) return;
    try {
      await deleteUnsentMail(id);
      toast({ title: t("unsentMails.deleted") });
      forgetMail(id);
    } catch (err) {
      toast({
        title: t("unsentMails.errorDeleting"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const handleDownload = async (id: string, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await downloadUnsentMail(id);
    } catch (err) {
      toast({
        title: t("unsentMails.errorDownloading"),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const resetPage = () => setPage(1);
  // Nothing to resend or delete: the bulk buttons wait for an unsent mail
  const noUnsentMail = !ids || ids.length === 0;

  return (
    <div>
      {canRunBulkTask && (
        <div className="mb-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleResendAll}
              disabled={!selection || noUnsentMail}
              title={noUnsentMail ? t("unsentMails.empty") : undefined}
              aria-describedby={selection ? undefined : BULK_HINT_ID}
              className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-blue-500"
            >
              <Send className="w-4 h-4" />
              {t("unsentMails.resendAll")}
            </button>
            <button
              onClick={handleDeleteAll}
              disabled={!selection || noUnsentMail}
              title={noUnsentMail ? t("unsentMails.empty") : undefined}
              aria-describedby={selection ? undefined : BULK_HINT_ID}
              className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-red-600"
            >
              <Eraser className="w-4 h-4" />
              {t("unsentMails.deleteAll")}
            </button>
          </div>
          {!selection && (
            <p id={BULK_HINT_ID} className="mt-2 text-sm text-gray-600">
              {t("unsentMails.bulkNeedsFullAddress")}
            </p>
          )}
        </div>
      )}

      {canPurge && (
        <div className="mb-4">
          <TaskRow
            title={t("unsentMails.purgeTitle")}
            description={t("unsentMails.purgeDesc")}
            doc={PURGE_DOC}
            risk="destructive"
            command={defaultCommand(PURGE_COMMAND, PURGE_PARAMS)}
            onRun={handlePurge}
          />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="flex-1 flex items-center gap-2">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="text"
            value={senderFilter}
            onChange={(e) => {
              setSenderFilter(e.target.value);
              resetPage();
            }}
            placeholder={t("unsentMails.searchSender")}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex-1 flex items-center gap-2">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="text"
            value={recipientFilter}
            onChange={(e) => {
              setRecipientFilter(e.target.value);
              resetPage();
            }}
            placeholder={t("unsentMails.searchRecipient")}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-hidden focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {isLoading && <p className="text-gray-500">{t("common.loading")}</p>}
      {error && <p className="text-red-500">{error}</p>}
      {!isLoading && !error && ids && filtered.length === 0 && (isFiltering
        ? <p className="text-sm text-gray-500 mt-4">{t("unsentMails.noMatch")}</p>
        : <EmptyState title={t("unsentMails.empty")} />
      )}

      {filtered.length > 0 && (
        <PaginationControls
          onFirst={() => setPage(1)}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
          onLast={() => setPage(totalPages)}
          disabledPrev={page <= 1}
          disabledNext={page >= totalPages}
          label={t("common.page", {
            page,
            totalPages,
            total: filtered.length,
          })}
          total={filtered.length}
        />
      )}

      <div>
        {pageItems.map(({ id }, index) => {
          const mail = mails[id];
          return (
            <Link
              key={id}
              to={`/unsent-mails/mail/${id}`}
              className="block space-y-1 p-4 bg-white rounded-2 my-2 hover:bg-gray-50 transition"
            >
              <div className="flex justify-between items-center">
                <div className="min-w-0">
                  <h4 className="text-sm font-medium leading-none">
                    <span className="text-gray-400 mr-2">
                      {pageStart + index + 1}/
                    </span>
                    {id}
                  </h4>
                  <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-4">
                    <span>
                      <span className="font-medium">{t("unsentMails.date")}:</span>{" "}
                      {mail ? new Date(mail.createdAt).toLocaleString(currentLocale()) : t("common.loading")}
                    </span>
                    <span>
                      <span className="font-medium">{t("unsentMails.sender")}:</span>{" "}
                      {mail ? (mail.mailFrom ?? "—") : t("common.loading")}
                    </span>
                    <span>
                      <span className="font-medium">{t("unsentMails.recipient")}:</span>{" "}
                      {mail ? mail.rcptTo.join(", ") : t("common.loading")}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {canResendOne && (
                    <button
                      className="p-2 rounded-md hover:bg-gray-200"
                      title={t("unsentMails.resendTooltip")}
                      onClick={(e) => handleResendOne(id, e)}
                    >
                      <RefreshCw className="w-4 h-4 text-blue-600" />
                    </button>
                  )}
                  {canDownload && (
                    <button
                      className="p-2 rounded-md hover:bg-gray-200"
                      title={t("unsentMails.downloadTooltip")}
                      onClick={(e) => handleDownload(id, e)}
                    >
                      <Download className="w-4 h-4 text-blue-600" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      className="p-2 rounded-md hover:bg-gray-200"
                      title={t("unsentMails.deleteTooltip")}
                      onClick={(e) => handleDelete(id, e)}
                    >
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </button>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
