import { apiClient } from "@/lib/apiClient";
import { AdditionalParams, ReIndexMode, RunTaskResponse, TaskDetailResponse, TaskRequest } from "./types";
import { appConfig } from "@/lib/config";

const parsePayloadToSearchParams = (payload: any) => {
  if (!payload) {
    return '';
  }

  const cleanedPayload: any = {};
  for (const key in payload) {
    if (payload[key]) {
      cleanedPayload[key] = payload[key]
    }
  }
  return new URLSearchParams(cleanedPayload).toString();
}

export const runMailBoxesTask = async (payload: TaskRequest, options?: any): Promise<any> => {
  const params = parsePayloadToSearchParams(payload);
  const response = await apiClient.post<any, any>(
    `/mailboxes?${params}`,
    {},
    {
      ...options,
    }
  );
  return response;
};

export const runMessageTask = async (payload: TaskRequest & AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams(payload);
  const response = await apiClient.post<any, any>(
    `/messages?${params}`
  );
  return response;
};

export const runQuotaTask = async (payload: TaskRequest & AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams(payload)
  const response = await apiClient.post<any, any>(
    `/quota/users?${params}`
  );
  return response;
};

export const runFixMappingTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ action: 'SolveInconsistencies', ...payload });
  const response = await apiClient.post<any, any>(
    `/cassandra/mappings?${params}`
  );
  return response;
};

export const runCleanupJmapUploadsTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ scope: 'expired', ...payload });
  const response = await apiClient.delete<any, any>(
    `/jmap/uploads?${params}`
  );
  return response;
}

export const runBlobGarbageCollectionTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ scope: 'unreferenced', ...payload });
  const response = await apiClient.delete<any, any>(
    `/blobs?${params}`
  );
  return response;
}

export const runPurgeDeletedMessagesTask = async (): Promise<any> => {
  const response = await apiClient.delete<any, any>(
    `/deletedMessages?scope=expired`
  );
  return response;
}

export const runPopulateEmailQueryViewTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'populateEmailQueryView', ...payload });
  return apiClient.post<any, any>(`/mailboxes?${params}`);
}

export type TwakeSpaceAction = 'purge' | 'reindex';

export const runTwakeSpaceTask = async (action: TwakeSpaceAction): Promise<any> =>
  apiClient.post<any, any>(`/spaces?action=${action}`);

export type RspamdReportAction = 'reportSpam' | 'reportHam';

// Rspamd extension of James: learns the Spam folders as spam, or every other folder but Trash as ham
export const runRspamdReportTask = async (action: RspamdReportAction, payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ action, ...payload });
  return apiClient.post<any, any>(`/rspamd?${params}`);
};

export const runMailUsageReportTask = async (): Promise<any> =>
  apiClient.post<any, any>('/quota/usage?action=report');

export interface AllUsersReindexResponse {
  taskIds?: Record<string, string>;
  erroredUsers?: string[];
}

// Schedules one reindexing task per user. Unlike other tasks, the backend returns
// synchronously a map of `username -> taskId` (taskIds) plus the users it could not
// schedule (erroredUsers) rather than a single task id.
// Mode is fixed to rebuildAll (reindex all, not fix outdated).
export const runAllUsersReindexTask = async (payload?: AdditionalParams): Promise<AllUsersReindexResponse> => {
  const params = parsePayloadToSearchParams({ action: 'reindex', mode: ReIndexMode.REBUILD_ALL, ...payload });
  return apiClient.post<any, any>(`/users?${params}`);
}

export const summarizeAllUsersReindex = (response?: AllUsersReindexResponse): { planned: number; errors: number } => ({
  planned: Object.keys(response?.taskIds ?? {}).length,
  errors: response?.erroredUsers?.length ?? 0,
});

export const reloadCertificates = async (port?: string): Promise<void> => {
  const query = new URLSearchParams({ "reload-certificate": "" });
  if (port) query.set("port", port);
  await apiClient.post(`/servers?${query.toString()}`);
};

export const cleanupMailbox = async (
  mailbox: "Trash" | "Spam",
  olderThan: string
): Promise<any> => {
  const query = new URLSearchParams({ olderThan, mailbox, useSavedDate: "" });
  return apiClient.delete(`/messages?${query.toString()}`);
};

export const cleanupOldTasks = async (olderThanDays: number): Promise<any> => {
  return apiClient.delete(`/tasks?olderThan=${olderThanDays}day`);
};

export const repositionTeamMailboxSystemRights = async (): Promise<void> => {
  await apiClient.post(`/team-mailboxes?action=repositionSystemRights`);
};

// ---------------------------------------------------------------------------
// Calendar-specific task runners
// ---------------------------------------------------------------------------

export const runImportLdapUsersTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'importFromLDAP', ...payload });
  return apiClient.post<any, any>(`/registeredUsers/tasks?${params}`);
};

export const runDomainMemberSyncTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'sync', ...payload });
  return apiClient.post<any, any>(`/addressbook/domain-members?${params}`);
};

export const runCalendarEventReindexTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'reindex', ...payload });
  return apiClient.post<any, any>(`/calendars?${params}`);
};

export const runCalendarEventArchivalTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'archive', ...payload });
  return apiClient.post<any, any>(`/calendars?${params}`);
};

export const runAlarmReschedulingTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ task: 'scheduleAlarms', ...payload });
  return apiClient.post<any, any>(`/calendars?${params}`);
};

export const runAddMissingFieldsTask = async (): Promise<any> => {
  return apiClient.post<any, any>(`/registeredUsers?action=addMissingFields`);
};

export const runRepublishCommonContactsTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams({ action: 'republish', ...payload });
  return apiClient.post<any, any>(`/contacts?${params}`);
};

export const runClearDomainMembersContactsTask = async (payload?: AdditionalParams): Promise<any> => {
  const params = parsePayloadToSearchParams(payload);
  return apiClient.delete<any, any>(`/addressbook/domain-members${params ? `?${params}` : ''}`);
};

// Sabre deletes the sync changes of every calendar and address book older than its retention
export const runPruneSyncChangesTask = async (): Promise<any> =>
  apiClient.post<any, any>(`/syncChanges?action=prune`);

// Reindexes the contacts of the owned address books of every user, domain and team into the autocomplete index
export const runContactAutocompleteReindexTask = async (): Promise<RunTaskResponse> =>
  apiClient.post<RunTaskResponse, RunTaskResponse>(`/contacts/autocomplete?task=reindex`);

// In DOMAIN mode, try domain-scoped task route first; fall back to global on 404.
// No session cache — 404 here means "task not owned by this domain", not a backend capability gap.
async function callTaskRoute<T>(
  domain: string | undefined,
  domainScopedFn: () => Promise<T>,
  globalFn: () => Promise<T>,
): Promise<T> {
  if (appConfig.mode !== 'DOMAIN' || !domain) return globalFn();
  try {
    return await domainScopedFn();
  } catch (err: any) {
    if (err?.response?.status === 404) return globalFn();
    throw err;
  }
}

export const getTaskDetail = async (id: string, domain?: string): Promise<TaskDetailResponse> =>
  callTaskRoute(
    domain,
    () => apiClient.get(`/domains/${encodeURIComponent(domain!)}/tasks/${encodeURIComponent(id)}`),
    () => apiClient.get(`/tasks/${encodeURIComponent(id)}`),
  );

// WebAdmin holds the request until the task ends or 30 s pass; the request itself gives up at 25 s,
// before proxies that cut idle requests at 30 s, and the caller asks again
export const TASK_AWAIT_REQUEST_MS = 25_000;

/** The task once it is over, or as it is after a little less than 30 s. */
export const awaitTask = async (id: string, domain?: string): Promise<TaskDetailResponse> =>
  callTaskRoute(
    domain,
    () => apiClient.get(`/domains/${encodeURIComponent(domain!)}/tasks/${encodeURIComponent(id)}/await?timeout=30s`, { timeout: TASK_AWAIT_REQUEST_MS }),
    () => apiClient.get(`/tasks/${encodeURIComponent(id)}/await?timeout=30s`, { timeout: TASK_AWAIT_REQUEST_MS }),
  );

export const cancelTask = async (id: string, domain?: string): Promise<any> =>
  callTaskRoute(
    domain,
    () => apiClient.delete(`/domains/${encodeURIComponent(domain!)}/tasks/${encodeURIComponent(id)}`),
    () => apiClient.delete(`/tasks/${encodeURIComponent(id)}`),
  );
