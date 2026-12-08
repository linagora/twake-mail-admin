import { ReactNode, useState } from "react";
import { Download, Eye, Loader2, Search, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import RestoreCriteriaBuilder from "../components/restore-criteria-builder";
import { DeletedMessage, RestoreCriterion, RestoreDeletedMessagesRequest } from "../types";
import { useToast } from "@/hooks/use-toast";
import { useTaskCreatedToast } from "@/hooks/use-task-created-toast";
import { useConfirm } from "@/hooks/use-confirm";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { RunTaskResponse } from "@/modules/common-tasks/types";
import { currentLocale } from "@/i18n/locale";
import { formatByteSize } from "@/i18n/format-size";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import { PaginationControls } from "@/components/custom/pagination-controls";
import { taskTypeLabel } from "@/modules/tasks/task-summary";
import { markFeatureUnavailable, useFeatureUnavailable } from "@/lib/unavailable-features";
import DeletedMessageViewer, { ViewedMessage } from "./deleted-message-viewer";
import { deletedMessageLabel, isMessageGone, isReadUnsupported, saveAsEml } from "./deleted-message-content";

const PAGE_SIZE = 10;

interface Props {
  label: string;
  onSearch: (body: RestoreDeletedMessagesRequest) => Promise<DeletedMessage[]>;
  // Without it the vault is browsed only: no restore of the criteria, nor of a single message
  onRestore?: (body: RestoreDeletedMessagesRequest) => Promise<RunTaskResponse>;
  canSearch?: boolean;
  canRestore?: boolean;
  // Without it the content of a deleted message can neither be viewed nor downloaded
  onReadMessage?: (messageId: string) => Promise<Blob>;
  canRead?: boolean;
  // Shown first in the open section, e.g. an action of its own
  intro?: ReactNode;
  // Replaces the description of the criteria, when they do not drive a restore
  criteriaDescription?: string;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(currentLocale());
  } catch {
    return iso;
  }
}

export default function UserDeletedMessageVault({
  label,
  onSearch,
  onRestore,
  canSearch = true,
  canRestore: restoreAllowed = true,
  onReadMessage,
  canRead: readAllowed = true,
  intro,
  criteriaDescription,
}: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const toastTaskCreated = useTaskCreatedToast();
  const confirm = useConfirm();
  const [open, setOpen, openContentId] = useSectionOpen("deleted-message-vault");
  const [criteria, setCriteria] = useState<RestoreCriterion[]>([]);
  const [limit, setLimit] = useState<number | undefined>(undefined);
  const [criteriaValid, setCriteriaValid] = useState(true);
  const [loading, setLoading] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [results, setResults] = useState<DeletedMessage[] | null>(null);
  const [searchedRequest, setSearchedRequest] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [viewed, setViewed] = useState<ViewedMessage | null>(null);
  const canRestore = restoreAllowed && !!onRestore;
  const readUnavailable = useFeatureUnavailable("deletedMessageContent");
  const readGranted = readAllowed && !!onReadMessage;
  const canRead = readGranted && !readUnavailable;
  const hasActions = canRestore || canRead;

  const buildRequest = (): RestoreDeletedMessagesRequest => ({
    combinator: "and",
    criteria,
    ...(limit !== undefined ? { limit } : {}),
  });

  // Search results only tell what Restore would act on while the criteria are still those of that search.
  const currentResults = searchedRequest === JSON.stringify(buildRequest()) ? results : null;
  const nothingToRestore = currentResults?.length === 0;

  const handleSearch = async () => {
    setLoading(true);
    setResults(null);
    setPage(1);
    try {
      const body = buildRequest();
      const data = await onSearch(body);
      setResults(data);
      setSearchedRequest(JSON.stringify(body));
    } catch (err) {
      toast({
        title: t("users.deletedVault.errorSearch"),
        description: <ErrorDisplayer error={err} />,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    const confirmed = await confirm({
      header: t("users.deletedVault.restoreTitle"),
      message: currentResults
        ? t("users.deletedVault.restoreConfirm", { count: currentResults.length, label })
        : t("users.deletedVault.restoreAllConfirm", { label }),
    });
    if (!confirmed) return;

    setRestoreLoading(true);
    try {
      const data = await onRestore!(buildRequest());
      toastTaskCreated(data.taskId, t("users.deletedVault.restoreStarted"), taskTypeLabel(t, "deleted-messages-restore"));
    } catch (err) {
      toast({
        title: t("users.deletedVault.errorRestoring"),
        description: <ErrorDisplayer error={err} />,
      });
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleRestoreOne = async (msg: DeletedMessage) => {
    const confirmed = await confirm({
      header: t("users.deletedVault.restoreTitle"),
      message: t("users.deletedVault.restoreOneConfirm", { label }),
    });
    if (!confirmed) return;

    setRestoringId(msg.messageId);
    try {
      const body: RestoreDeletedMessagesRequest = {
        combinator: "and",
        criteria: [
          {
            fieldName: "messageId",
            operator: "equals",
            value: msg.messageId,
          },
        ],
      };
      const data = await onRestore!(body);
      toastTaskCreated(data.taskId, t("users.deletedVault.restoreStarted"), taskTypeLabel(t, "deleted-messages-restore"));
    } catch (err) {
      toast({
        title: t("users.deletedVault.errorRestoring"),
        description: <ErrorDisplayer error={err} />,
      });
    } finally {
      setRestoringId(null);
    }
  };

  // The message is gone from the vault: the list is read again, or the row dropped when that fails
  const refreshAfterGone = async (gone: DeletedMessage) => {
    const refreshed = await onSearch(JSON.parse(searchedRequest!))
      .catch(() => (results ?? []).filter((msg) => msg.messageId !== gone.messageId));
    setResults(refreshed);
    setPage((current) => Math.min(current, Math.ceil(refreshed.length / PAGE_SIZE) || 1));
  };

  const readMessage = async (msg: DeletedMessage, handleContent: (content: Blob) => Promise<void> | void) => {
    setReadingId(msg.messageId);
    try {
      await handleContent(await onReadMessage!(msg.messageId));
    } catch (err) {
      if (isReadUnsupported(err)) {
        markFeatureUnavailable("deletedMessageContent");
      } else if (isMessageGone(err)) {
        toast({ title: t("users.deletedVault.messageGone") });
        await refreshAfterGone(msg);
      } else {
        toast({ title: t("users.deletedVault.errorReading"), description: <ErrorDisplayer error={err} /> });
      }
    } finally {
      setReadingId(null);
    }
  };

  const handleView = (msg: DeletedMessage) =>
    readMessage(msg, async (content) => setViewed({ message: msg, content, text: await content.text() }));

  const handleDownload = (msg: DeletedMessage) =>
    readMessage(msg, (content) => saveAsEml(content, msg.messageId));

  const totalPages = results ? Math.ceil(results.length / PAGE_SIZE) || 1 : 1;
  const pageItems = results
    ? results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    : [];

  return (
    <div className="mt-6">
      <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
        {t("users.deletedVault.title")}
      </SectionToggle>

      {open && (
        <div id={openContentId} className="mt-3 space-y-4">
          {intro}
          {(canSearch || canRestore) && (
            <>
              <RestoreCriteriaBuilder
                flagIncomplete
                description={criteriaDescription}
                onChange={(c, l, valid) => {
                  setCriteria(c);
                  setLimit(l);
                  setCriteriaValid(valid);
                }}
              />

              <div className="flex items-center gap-2">
                {canSearch && (
                  <Button
                    size="sm"
                    onClick={handleSearch}
                    disabled={loading || restoreLoading || !criteriaValid}
                    className="flex items-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    {t("users.deletedVault.search")}
                  </Button>
                )}
                {canRestore && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleRestore}
                    disabled={loading || restoreLoading || !criteriaValid || nothingToRestore}
                    className="flex items-center gap-2 text-green-700 border-green-600 hover:bg-green-50"
                  >
                    {restoreLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                    {t("users.deletedVault.restore")}
                  </Button>
                )}
              </div>
            </>
          )}

          {readGranted && readUnavailable && results !== null && (
            <p role="status" className="text-sm text-muted-foreground">{t("users.deletedVault.readUnavailable")}</p>
          )}

          {results !== null && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {t("users.deletedVault.found", { count: results.length })}
                {totalPages > 1 && ` — ${t("common.pageOf", { page, count: pageItems.length })}`}
              </p>

              <div className="overflow-x-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground w-10">#</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.subject")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.sender")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.recipients")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.deliveryDate")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.deletionDate")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.attachment")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.size")}</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{t("users.deletedVault.messageId")}</th>
                      {hasActions && (
                        <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground w-10">{t("users.deletedVault.actions")}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.length === 0 ? (
                      <tr>
                        <td colSpan={hasActions ? 10 : 9} className="px-3 py-4 text-center text-muted-foreground">
                          {t("users.deletedVault.empty")}
                        </td>
                      </tr>
                    ) : (
                      pageItems.map((msg, i) => {
                        const rowNum = (page - 1) * PAGE_SIZE + i + 1;
                        const item = deletedMessageLabel(msg);
                        const restoreOneLabel = t("users.deletedVault.restoreOne", { item });
                        const viewLabel = t("users.deletedVault.view", { item });
                        const downloadLabel = t("users.deletedVault.download", { item });
                        const reading = readingId === msg.messageId;
                        return (
                          <tr key={msg.messageId} className="border-b last:border-0 hover:bg-gray-50">
                            <td className="px-3 py-2 text-muted-foreground text-xs">{rowNum}</td>
                            <td className="px-3 py-2 max-w-[200px] truncate" title={msg.subject}>
                              {msg.subject || <span className="text-muted-foreground italic">—</span>}
                            </td>
                            <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{msg.sender}</td>
                            <td className="px-3 py-2 text-xs max-w-[180px]">
                              {msg.recipients.join(", ")}
                            </td>
                            <td className="px-3 py-2 text-xs whitespace-nowrap">{formatDate(msg.deliveryDate)}</td>
                            <td className="px-3 py-2 text-xs whitespace-nowrap">{formatDate(msg.deletionDate)}</td>
                            <td className="px-3 py-2 text-xs text-center">
                              {msg.hasAttachment ? t("common.yes") : t("common.no")}
                            </td>
                            <td className="px-3 py-2 text-xs whitespace-nowrap">{formatByteSize(msg.size)}</td>
                            <td className="px-3 py-2 font-mono text-xs text-muted-foreground whitespace-nowrap">
                              {msg.messageId}
                            </td>
                            {hasActions && (
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-1">
                                  {canRead && (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="icon"
                                        className="rounded-sm"
                                        onClick={() => handleView(msg)}
                                        disabled={reading}
                                        title={viewLabel}
                                        aria-label={viewLabel}
                                      >
                                        {reading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="icon"
                                        className="rounded-sm"
                                        onClick={() => handleDownload(msg)}
                                        disabled={reading}
                                        title={downloadLabel}
                                        aria-label={downloadLabel}
                                      >
                                        <Download className="w-4 h-4" />
                                      </Button>
                                    </>
                                  )}
                                  {canRestore && (
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      className="rounded-sm text-green-700 border-green-600 hover:bg-green-50"
                                      onClick={() => handleRestoreOne(msg)}
                                      disabled={restoringId === msg.messageId || restoreLoading}
                                      title={restoreOneLabel}
                                      aria-label={restoreOneLabel}
                                    >
                                      {restoringId === msg.messageId ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                      ) : (
                                        <RotateCcw className="w-4 h-4" />
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <PaginationControls
                  onFirst={() => setPage(1)}
                  onPrev={() => setPage((p) => Math.max(1, p - 1))}
                  onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
                  onLast={() => setPage(totalPages)}
                  disabledPrev={page === 1}
                  disabledNext={page === totalPages}
                  label={t("common.page", { page, totalPages, total: results!.length })}
                  total={results!.length}
                />
              )}
            </div>
          )}
        </div>
      )}
      <DeletedMessageViewer viewed={viewed} onClose={() => setViewed(null)} />
    </div>
  );
}
