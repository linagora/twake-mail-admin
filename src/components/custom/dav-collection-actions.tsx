/**
 * Controls shared by every DAV collection section: the calendars and the address
 * books of a user, the team calendars and the resources of a domain. All are DAV
 * collections, counted, exported and imported through routes that differ only by
 * their owner, their path and their media type.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, Loader2, Upload, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useToast } from "@/hooks/use-toast";
import { useTaskCreatedToast } from "@/hooks/use-task-created-toast";
import { taskTypeLabel } from "@/modules/tasks/task-summary";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { importRefusalOf, type ImportRefusal } from "@/components/custom/import-refusal";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { getTaskDetail } from "@/modules/common-tasks/api-client";
import { TaskStatus, type RunTaskResponse } from "@/modules/common-tasks/types";
import { useDomain } from "@/modules/domain-admin/domain-context";

// Number of resources held by a DAV collection: events for a calendar,
// contacts for an address book.
export interface CollectionCount {
  count: number;
}

const BUTTON_CLASS = "inline-flex items-center p-1.5 rounded-md hover:bg-gray-200 transition disabled:opacity-50";

// An import lands asynchronously, so the counter is read again once its task has
// run. Long enough for the imports an operator triggers by hand, and bounded:
// past that the counter simply waits for the next time the section is opened.
const TASK_POLL_INTERVAL_MS = 2000;
const TASK_POLL_ATTEMPTS = 30;

interface CollectionProps {
  // Whoever the collection hangs from: a username, or a domain for the
  // collections a domain owns.
  owner: string;
  collectionId: string;
}

/**
 * Resource count of a single collection, fetched on mount — the sections only
 * render their rows once expanded, so each collection is counted lazily, and
 * independently of its siblings.
 */
export function CollectionCountBadge({
  owner,
  collectionId,
  count,
  icon: Icon,
  title,
}: CollectionProps & {
  count: (owner: string, collectionId: string) => Promise<CollectionCount>;
  icon: LucideIcon;
  title: string;
}) {
  const fetchCount = useCallback(
    () => count(owner, collectionId),
    [count, owner, collectionId]
  );
  const { data, isLoading } = useFetchData<CollectionCount>(fetchCount);

  if (isLoading) return <span className="inline-block w-8 h-3 rounded animate-pulse bg-gray-200" />;
  // A collection whose count cannot be read stays listed, simply without it.
  if (!data) return null;

  return (
    <span className="inline-flex items-center gap-1 text-xs text-gray-500" title={title}>
      <Icon className="w-3 h-3" />
      {data.count}
    </span>
  );
}

/**
 * The name of an icon action, written next to it from md up; below, the icon and its title only.
 * The button keeps its title as accessible name, which starts with this shorter label.
 */
export function ActionLabel({ label }: { label?: string }) {
  return label ? <span className="hidden md:inline ml-1 text-sm text-gray-700">{label}</span> : null;
}

export function ExportCollectionButton({
  owner,
  collectionId,
  name,
  extension,
  exportCollection,
  title,
  errorTitle,
  label,
}: CollectionProps & {
  name: string;
  extension: string;
  exportCollection: (owner: string, collectionId: string) => Promise<Blob>;
  title: string;
  errorTitle: string;
  // A short name shown next to the icon on wide screens
  label?: string;
}) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      download(await exportCollection(owner, collectionId), fileName(name, extension));
    } catch (err) {
      toast({ title: errorTitle, description: <ErrorDisplayer error={err} /> });
    } finally {
      setExporting(false);
    }
  };

  return (
    <button onClick={handleExport} disabled={exporting} className={BUTTON_CLASS} title={title} aria-label={title}>
      {exporting
        ? <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-600" />
        : <Download className="w-3.5 h-3.5 text-gray-600" />}
      <ActionLabel label={label} />
    </button>
  );
}

export function ImportCollectionButton({
  owner,
  collectionId,
  accept,
  importCollection,
  title,
  taskType,
  errorTitle,
  errorTitleFor,
  emptyTitle,
  isEmpty,
  onImported,
  label,
}: CollectionProps & {
  accept: string;
  importCollection: (
    owner: string,
    collectionId: string,
    content: string
  ) => Promise<RunTaskResponse>;
  title: string;
  // The WebAdmin type of the import task: its toast names it as the Tasks list does
  taskType: string;
  errorTitle: string;
  // A title naming what a failure means for this collection, errorTitle otherwise
  errorTitleFor?: (err: unknown) => string | undefined;
  // A file holding nothing to import is refused with emptyTitle, without any request.
  isEmpty?: (content: string) => boolean;
  emptyTitle?: string;
  // Called once the import task is over, so the row can re-read its counter.
  onImported: () => void;
  // A short name shown next to the icon on wide screens
  label?: string;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const toastTaskCreated = useTaskCreatedToast();
  const domain = useDomain() || undefined;
  // Only the global Tasks page lists tasks by type: a domain one lists none, or not by type.
  const canListTasks = useIsAllowed("GET", "/tasks") && !domain;
  const inputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  // The task outlives a collapsed section: nothing is polled or set afterwards.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared right away so that re-picking the same file fires a change again.
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const content = await file.text();
      if (isEmpty?.(content)) {
        toast({ title: emptyTitle ?? errorTitle });
        return;
      }
      const { taskId } = await importCollection(owner, collectionId, content);
      toastTaskCreated(taskId, undefined, taskTypeLabel(t, taskType));
      await waitForTask(taskId, domain, () => mounted.current);
      if (mounted.current) onImported();
    } catch (err) {
      toast({
        title: errorTitleFor?.(err) ?? errorTitle,
        description: (
          <ImportFailure
            error={err}
            refusal={importRefusalOf(err)}
            pendingTasksUrl={canListTasks ? `/tasks?type=${encodeURIComponent(taskType)}` : undefined}
          />
        ),
      });
    } finally {
      if (mounted.current) setImporting(false);
    }
  };

  return (
    <>
      <input type="file" accept={accept} ref={inputRef} onChange={handleFile} className="hidden" />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={importing}
        className={BUTTON_CLASS}
        title={title}
        aria-label={title}
      >
        {importing
          ? <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-600" />
          : <Upload className="w-3.5 h-3.5 text-gray-600" />}
        <ActionLabel label={label} />
      </button>
    </>
  );
}

/**
 * An import the server refused: what its limits mean for the operator, when one of them
 * was hit, then the server message. No task was created, so none is announced.
 */
function ImportFailure({
  error,
  refusal,
  pendingTasksUrl,
}: {
  error: unknown;
  refusal?: ImportRefusal;
  // The Tasks list of this import type, offered when too many imports are pending
  pendingTasksUrl?: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      {refusal && <p className="mb-1">{t(`common.importRefused.${refusal}`)}</p>}
      {refusal === "tooManyPending" && pendingTasksUrl && (
        <p className="mb-1">
          <Link className="text-blue-500 hover:underline" to={pendingTasksUrl}>
            {t("common.importRefused.pendingTasksLink")}
          </Link>
        </p>
      )}
      <ErrorDisplayer error={error} />
    </>
  );
}

/**
 * Waits for a task altering a collection to leave its running state. Reading the
 * task is best effort: a client whose permissions do not cover the task routes, or
 * a task still running after the last attempt, simply stops being waited for.
 */
export async function waitForTask(
  taskId: string,
  domain: string | undefined,
  keepWaiting: () => boolean
): Promise<void> {
  for (let attempt = 0; attempt < TASK_POLL_ATTEMPTS; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, TASK_POLL_INTERVAL_MS));
    if (!keepWaiting()) return;
    try {
      const { status } = await getTaskDetail(taskId, domain);
      if (status !== TaskStatus.WAITING && status !== TaskStatus.IN_PROGRESS) return;
    } catch {
      // Not readable: the task was accepted all the same, stop waiting.
      return;
    }
  }
}

function fileName(name: string, extension: string): string {
  // Letters of any language kept: "Calendrier principal" -> Calendrier_principal.ics
  const safe = name.replace(/[^\p{L}\p{N}._-]+/gu, "_").replace(/^_+|_+$/g, "");
  return `${safe || "export"}.${extension}`;
}

function download(blob: Blob, name: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
