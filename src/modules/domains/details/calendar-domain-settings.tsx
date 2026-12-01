import { useCallback, useEffect, useId, useState } from "react";
import axios from "axios";
import { Save, Loader2, RotateCcw, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useIsAllowed } from "@/lib/proxy-resolver-context";
import { useFetchData } from "@/hooks/use-fetch-data";
import { getDomainSettings, reapplyUserSearchMode, updateDomainSettings } from "../api-client";
import { DomainSettings, DomainSettingsValues } from "../types";
import { useToast } from "@/hooks/use-toast";
import ErrorDisplayer from "@/components/custom/error-displayer";
import { Button } from "@/components/ui/button";
import { ToastAction } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SectionToggle, useSectionOpen } from "@/components/custom/collapsible-section";

// Radix selects cannot hold an empty value, so a sentinel represents "null"
// (i.e. clear the setting and fall back to the system default).
const DEFAULT_SENTINEL = "__default__";

interface Props {
  domain: string;
  defaultOpen?: boolean;
}

interface Option {
  value: string;
  label: string;
}

function toValues(s: DomainSettings): DomainSettingsValues {
  return {
    userSearchMode: s.userSearchMode,
    resourceSearchEnabled: s.resourceSearchEnabled,
    defaultCalendarPublicVisibility: s.defaultCalendarPublicVisibility,
    calendarPublicVisibilitySettingEnabled: s.calendarPublicVisibilitySettingEnabled,
  };
}

export function SettingRow({
  label,
  hint,
  defaultLabel,
  effect,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  // What the setting changes for the users of the domain
  hint?: string;
  // What the value picked does, shown under the select
  effect?: string;
  defaultLabel: string;
  value: string;
  options: Option[];
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const triggerId = useId();
  const hintId = useId();
  const effectId = useId();
  const describedBy = [hint && hintId, effect && effectId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={triggerId} className="text-sm font-medium">{label}</label>
      {hint && <p id={hintId} className="text-xs text-gray-500">{hint}</p>}
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={triggerId} className="w-[240px]" aria-describedby={describedBy}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_SENTINEL}>{defaultLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {effect && <p id={effectId} className="text-xs text-gray-600">{effect}</p>}
    </div>
  );
}

type Field = keyof DomainSettingsValues;

// Each setting: the key of its option labels, and its values as the select holds them
const FIELDS: { field: Field; optionsKey: string; values: string[] }[] = [
  { field: "userSearchMode", optionsKey: "userSearchModeOptions", values: ["enabled", "limited", "disabled"] },
  { field: "resourceSearchEnabled", optionsKey: "booleanOptions", values: ["true", "false"] },
  { field: "defaultCalendarPublicVisibility", optionsKey: "visibilityOptions", values: ["read", "private"] },
  { field: "calendarPublicVisibilitySettingEnabled", optionsKey: "booleanOptions", values: ["true", "false"] },
];

const BOOLEAN_FIELDS: Field[] = ["resourceSearchEnabled", "calendarPublicVisibilitySettingEnabled"];

const toSelect = (value: DomainSettingsValues[Field]): string => (value === null ? DEFAULT_SENTINEL : String(value));

const fromSelect = (field: Field, value: string): DomainSettingsValues[Field] =>
  value === DEFAULT_SENTINEL ? null : BOOLEAN_FIELDS.includes(field) ? value === "true" : (value as DomainSettingsValues[Field]);

// The side service answers 500 when it could not apply the access rule of the
// Domain members address book; sending the same request again is safe
const isAccessRuleFailure = (err: unknown) => axios.isAxiosError(err) && err.response?.status === 500;

// What the user search mode does to the Domain members address book
const userSearchModeEffect = (mode: DomainSettingsValues["userSearchMode"]) => `domains.domainSettings.userSearchModeEffects.${mode ?? "default"}`;

export default function CalendarDomainSettings({ domain, defaultOpen = false }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const canView = useIsAllowed("GET", "/domains/{domain}/settings");
  const canUpdate = useIsAllowed("PUT", "/domains/{domain}/settings");
  const canReapply = useIsAllowed("PATCH", "/domains/{domain}/settings");

  const [open, setOpen, openContentId] = useSectionOpen("settings", defaultOpen);

  const fetchSettings = useCallback(() => getDomainSettings(domain), [domain]);
  const { data: settings, isLoading, error, refresh } = useFetchData<DomainSettings>(
    open && canView ? fetchSettings : null
  );

  const [values, setValues] = useState<DomainSettingsValues | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setValues(toValues(settings));
      setDirty(false);
    }
  }, [settings]);

  if (!canView) return null;

  const handleReset = () => {
    if (settings) {
      setValues(toValues(settings));
      setDirty(false);
    }
  };

  const updateField = (field: Field, val: DomainSettingsValues[Field]) => {
    setValues((prev) => (prev ? { ...prev, [field]: val } : prev));
    setDirty(true);
  };

  // Both requests carry the user search mode: a 500 means its access rule was not applied
  const submit = async (request: () => Promise<void>, savedKey: string, errorKey: string): Promise<void> => {
    setSaving(true);
    try {
      await request();
      toast({ title: t(savedKey) });
      await refresh();
    } catch (err) {
      const retryable = isAccessRuleFailure(err);
      toast({
        title: t(retryable ? "domains.domainSettings.accessRuleFailed" : errorKey),
        description: (
          <>
            {retryable && <p>{t("domains.domainSettings.accessRuleRetry")}</p>}
            <ErrorDisplayer error={err} />
          </>
        ),
        action: retryable ? (
          <ToastAction altText={t("domains.domainSettings.retry")} onClick={() => submit(request, savedKey, errorKey)}>
            {t("domains.domainSettings.retry")}
          </ToastAction>
        ) : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (!values) return;
    const sent = values;
    return submit(() => updateDomainSettings(domain, sent), "domains.domainSettings.saved", "domains.domainSettings.errorSaving");
  };

  // Sends the stored mode again, so that its access rule is applied to an address book created before it existed
  const handleReapply = () => {
    if (!settings) return;
    const mode = settings.userSearchMode;
    return submit(() => reapplyUserSearchMode(domain, mode), "domains.domainSettings.reapplied", "domains.domainSettings.errorReapplying");
  };

  const optionLabel = (optionsKey: string, value: string) => t(`domains.domainSettings.${optionsKey}.${value}`);

  // The system default is known only while nothing is stored: the resolved value is then that default
  const systemDefault = (field: Field, optionsKey: string): string | null =>
    settings && settings[field] === null ? optionLabel(optionsKey, String(settings.resolved[field])) : null;

  const defaultLabel = (field: Field, optionsKey: string) => {
    const value = systemDefault(field, optionsKey);
    return value ? t("domains.domainSettings.useDefaultWithValue", { value }) : t("domains.domainSettings.useDefault");
  };

  // What applies once saved: the value picked, or the system default it falls back to
  const effective = (field: Field, optionsKey: string): { label: string; pending: boolean } => {
    if (!settings || !values) return { label: "", pending: false };
    const picked = values[field];
    if (picked === settings[field]) return { label: optionLabel(optionsKey, String(settings.resolved[field])), pending: false };
    const label = picked === null
      ? systemDefault(field, optionsKey) ?? t("domains.domainSettings.useDefault")
      : optionLabel(optionsKey, String(picked));
    return { label, pending: true };
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <SectionToggle open={open} onToggle={() => setOpen(!open)} controls={openContentId}>
          {t("domains.domainSettings.title")}
        </SectionToggle>
      </div>

      {open && (
        <div id={openContentId} className="mt-2">
          {isLoading && <div className="h-[40px] rounded-2 animate-pulse bg-gray-200" />}
          {error && <p className="text-red-500 mt-2">{t("common.errorPrefix", { message: error })}</p>}

          {settings && values && (
            <div className="mt-2 space-y-4 max-w-xl">
              {FIELDS.map(({ field, optionsKey, values: choices }) => (
                <SettingRow
                  key={field}
                  label={t(`domains.domainSettings.${field}`)}
                  hint={t(`domains.domainSettings.hints.${field}`)}
                  effect={field === "userSearchMode" ? t(userSearchModeEffect(values.userSearchMode)) : undefined}
                  defaultLabel={defaultLabel(field, optionsKey)}
                  value={toSelect(values[field])}
                  options={choices.map((value) => ({ value, label: optionLabel(optionsKey, value) }))}
                  disabled={!canUpdate}
                  onChange={(v) => updateField(field, fromSelect(field, v))}
                />
              ))}

              {/* Right under the selects, visible as soon as a change is made */}
              {canUpdate && dirty && (
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" size="sm" onClick={handleReset} disabled={saving}>
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                    {t("common.cancel")}
                  </Button>
                  <Button size="sm" onClick={handleSave} disabled={saving}>
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                    ) : (
                      <Save className="w-3.5 h-3.5 mr-1" />
                    )}
                    {t("common.save")}
                  </Button>
                </div>
              )}

              {/* Saving a change sends the mode too, so the action is offered only on the stored settings */}
              {canReapply && !dirty && (
                <div className="flex flex-col gap-1">
                  <p className="text-xs text-gray-500">{t("domains.domainSettings.reapplyNote")}</p>
                  <div>
                    <Button variant="outline" size="sm" onClick={handleReapply} disabled={saving}>
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                      {t("domains.domainSettings.reapply")}
                    </Button>
                  </div>
                </div>
              )}

              <div className="rounded-md border bg-gray-50 p-3 text-sm">
                <p className="font-medium text-gray-700 mb-1">
                  {t("domains.domainSettings.effective")}
                </p>
                <ul className="space-y-0.5 text-gray-600">
                  {FIELDS.map(({ field, optionsKey }) => {
                    const { label, pending } = effective(field, optionsKey);
                    return (
                      <li key={field} className="flex justify-between gap-4">
                        <span>{t(`domains.domainSettings.${field}`)}</span>
                        <span className="font-medium">
                          {label}
                          {pending && <> <span className="font-normal text-gray-500">{t("domains.domainSettings.notSaved")}</span></>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
