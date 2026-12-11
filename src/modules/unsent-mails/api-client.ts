import { apiClient, getRaw } from "@/lib/apiClient";
import {
  UnsentMailId,
  UnsentMail,
  UnsentMailSelection,
  TaskResponse,
} from "./types";

/** The selection the listing, resend and delete routes all share. */
export const unsentMailSelectionParams = (
  { sender, recipient, limit }: UnsentMailSelection = {},
  base?: Record<string, string>
): URLSearchParams => {
  const params = new URLSearchParams(base);
  if (sender) params.append("sender", sender);
  if (recipient) params.append("recipient", recipient);
  if (limit) params.append("limit", String(limit));
  return params;
};

export const getUnsentMailIds = async (
  selection?: UnsentMailSelection
): Promise<UnsentMailId[]> => {
  const query = unsentMailSelectionParams(selection).toString();
  return apiClient.get<any, UnsentMailId[]>(
    `/unsentMails${query ? `?${query}` : ""}`
  );
};

export const getUnsentMail = async (id: string): Promise<UnsentMail> =>
  apiClient.get<any, UnsentMail>(`/unsentMails/${encodeURIComponent(id)}`);

export const deleteUnsentMail = async (id: string): Promise<void> => {
  await apiClient.delete(`/unsentMails/${encodeURIComponent(id)}`);
};

export const resendAllUnsentMails = async (
  selection?: UnsentMailSelection
): Promise<TaskResponse> => {
  const params = unsentMailSelectionParams(selection, { action: "resend" });
  return apiClient.post<any, TaskResponse>(`/unsentMails?${params.toString()}`);
};

export const deleteAllUnsentMails = async (
  selection?: UnsentMailSelection
): Promise<TaskResponse> => {
  const params = unsentMailSelectionParams(selection, { action: "delete" });
  return apiClient.post<any, TaskResponse>(`/unsentMails?${params.toString()}`);
};

/**
 * Deletes, without sending them, the unsent mails created more than `olderThan` ago
 * (the server defaults to 30d). Never carries the sender, recipient or limit selection:
 * the server refuses them on this action.
 */
export const purgeUnsentMails = async (olderThan?: string): Promise<TaskResponse> => {
  const params = new URLSearchParams({ action: "purge" });
  const trimmed = olderThan?.trim();
  if (trimmed) params.append("olderThan", trimmed);
  return apiClient.post<any, TaskResponse>(`/unsentMails?${params.toString()}`);
};

/**
 * The resend of a single mail answers 404, and submits no task, when the mail
 * is gone: already resent or deleted since the page was loaded.
 */
export const isUnsentMailGone = (error: unknown): boolean =>
  (error as { response?: { status?: number } })?.response?.status === 404;

export const resendUnsentMail = async (id: string): Promise<TaskResponse> => {
  return apiClient.post<any, TaskResponse>(
    `/unsentMails/${encodeURIComponent(id)}?action=resend`
  );
};

export async function downloadUnsentMail(id: string): Promise<void> {
  const response = await getRaw<Blob>(`/unsentMails/${encodeURIComponent(id)}`, {
    headers: { Accept: "message/rfc822" },
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${id}.eml`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
