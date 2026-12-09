import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import { useUserMappingsRevision } from "./user-mappings-revision";
import {
  getUserMappings,
  getUserMappingSources,
  deleteUserMappingSources,
  UserMappingEntry,
} from "../api-client";
import { useToast } from "@/hooks/use-toast";
import { useConfirm } from "@/hooks/use-confirm";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";
import { isKeptCopy } from "@/modules/mappings/kept-copies";

interface Props {
  username: string;
}

const SOURCE_TYPES = ["address", "alias", "forward", "group"] as const;
type SourceType = (typeof SOURCE_TYPES)[number];

// The user forwarding to itself is the copy kept in its mailbox, not a forward: same rule as the Mappings page
const isOwnKeptCopy = (username: string, mapping: UserMappingEntry) =>
  isKeptCopy({ source: username, type: mapping.type, destination: mapping.mapping });

const isKeptCopySource = (username: string, type: SourceType, source: string) =>
  type === "forward" && source === username;

export default function UserMappings({ username }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const confirm = useConfirm();
  const canView = useIsAllowed("GET", "/mappings/user/{username}");
  // Reverse lookup across every domain: a profile may grant the user's own
  // mappings without the sources other addresses point at it with.
  const canViewSources = useIsAllowed("GET", "/mappings/sources/{username}");
  const canDeleteSources = useIsAllowed("DELETE", "/mappings/sources/{username}");

  const [open, setOpen, openContentId] = useSectionOpen("mappings");
  const { revision, notifyMappingsChanged } = useUserMappingsRevision();

  // Mappings originating from user
  const fetchMappings = useCallback(() => getUserMappings(username), [username]);
  const {
    data: mappings,
    isLoading: loadingMappings,
    error: errorMappings,
  } = useFetchData<UserMappingEntry[]>(canView ? fetchMappings : null, revision);

  // Sources pointing to user (one per type)
  const fetchSources = useCallback(async () => {
    const results: { type: SourceType; sources: string[] }[] = [];
    for (const type of SOURCE_TYPES) {
      try {
        const sources = await getUserMappingSources(username, type);
        if (sources.length > 0) {
          results.push({ type, sources });
        }
      } catch {
        // type may not apply, skip
      }
    }
    return results;
  }, [username]);
  const {
    data: sourcesData,
    isLoading: loadingSources,
    error: errorSources,
  } = useFetchData<{ type: SourceType; sources: string[] }[]>(canView && canViewSources ? fetchSources : null, revision);

  const sortedMappings = useMemo(() => {
    if (!mappings) return [];
    return [...mappings].sort((a, b) => a.type.localeCompare(b.type));
  }, [mappings]);

  if (!canView) return null;

  const typeLabel = (type: SourceType) => t(`users.mappings.sourceTypes.${type}`);

  // WebAdmin names the types in English: shown in the UI language, the kept copy as on the Mappings page
  const mappingTypeLabel = (mapping: UserMappingEntry) =>
    isOwnKeptCopy(username, mapping)
      ? t("mappings.forwardCopyKept")
      : t(`mappings.typeNames.${mapping.type}`, { defaultValue: mapping.type });

  const removalConsequence = (type: SourceType, sources: string[]) =>
    sources.some((source) => isKeptCopySource(username, type, source))
      ? t("mappings.removeKeptCopyConsequence", { source: username })
      : undefined;

  const handleDeleteSources = async (type: SourceType, sources: string[]) => {
    const label = typeLabel(type);
    const consequence = removalConsequence(type, sources);
    const confirmed = await confirm({
      header: t("users.mappings.removeAllSources", { type: label }),
      destructive: true,
      confirmLabel: t("common.remove"),
      message: t("users.mappings.removeAllSourcesConfirm", { type: label, username, sources: sources.join(", ") }),
      ...(consequence && { consequence }),
    });
    if (!confirmed) return;
    try {
      await deleteUserMappingSources(username, type);
      toast({ title: t("users.mappings.sourcesRemoved", { type: label, username }) });
      notifyMappingsChanged();
    } catch (err) {
      toast({
        title: t("users.mappings.errorRemovingSources", { type: label, username }),
        description: <ErrorDisplayer error={err} />,
      });
    }
  };

  const isLoading = loadingMappings || loadingSources;
  const totalCount =
    (mappings?.length ?? 0) +
    (sourcesData?.reduce((sum, s) => sum + s.sources.length, 0) ?? 0);

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t("users.mappings.title")}
          {!isLoading && (
            <span className="text-sm font-normal text-gray-500">
              ({totalCount})
            </span>
          )}
        </SectionToggle>
      </div>

      {open && (
        <div id={openContentId} className="mt-2">
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2">
              <div className="h-[58px] rounded-2 animate-pulse bg-gray-200" />
            </div>
          )}
          {errorMappings && <p className="text-red-500 mt-2">{t("users.mappings.errorLoading")} {errorMappings}</p>}
          {errorSources && <p className="text-red-500 mt-2">{t("users.mappings.errorLoadingSources")} {errorSources}</p>}

          {/* Mappings originating from user */}
          {sortedMappings.length > 0 && (
            <div className="mt-2">
              <h4 className="text-sm font-semibold text-gray-600 mb-1">{t("users.mappings.from")}</h4>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="text-left px-4 py-2 text-sm font-medium">#</th>
                    <th className="text-left px-4 py-2 text-sm font-medium">{t("users.mappings.type")}</th>
                    <th className="text-left px-4 py-2 text-sm font-medium">{t("users.mappings.destination")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMappings.map((m, index) => (
                    <tr key={`${m.type}-${m.mapping}-${index}`} className="border-b hover:bg-gray-50">
                      <td className="px-4 py-2 text-sm text-gray-500">{index + 1}</td>
                      <td className="px-4 py-2 text-sm">{mappingTypeLabel(m)}</td>
                      <td className="px-4 py-2 text-sm [overflow-wrap:anywhere]">{m.mapping}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Sources pointing to user */}
          {sourcesData && sourcesData.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-gray-600 mb-1">{t("users.mappings.sources")}</h4>
              {sourcesData.map(({ type, sources }) => (
                <div key={type} className="mt-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium">{typeLabel(type)}</span>
                    <span className="text-sm text-gray-500">({sources.length})</span>
                    {canDeleteSources && (
                      <button
                        onClick={() => handleDeleteSources(type, sources)}
                        className="p-1 rounded-md hover:bg-red-100 text-red-500 transition"
                        title={t("users.mappings.removeAllSources", { type: typeLabel(type) })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {sources.map((source, index) => (
                    <div
                      key={source}
                      className="space-y-1 p-3 bg-gray-50 rounded-2 my-1 flex items-center"
                    >
                      <span className="text-gray-500 mr-2 text-sm">{index + 1}/</span>
                      <span className="text-sm min-w-0 [overflow-wrap:anywhere]">{source}</span>
                      {isKeptCopySource(username, type, source) && (
                        <span className="ml-2 text-sm text-gray-500">{t("users.mappings.keptCopySource")}</span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {!isLoading && totalCount === 0 && (
            <p className="mt-2 text-sm text-gray-500">{t("users.mappings.empty")}</p>
          )}
        </div>
      )}
    </div>
  );
}
