import { Copy, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { DeletedMessage } from "../types";
import { deletedMessageLabel, MimeSummary, saveAsEml, summarizeMime } from "./deleted-message-content";

export interface ViewedMessage {
  message: DeletedMessage;
  content: Blob;
  text: string;
}

interface Props {
  viewed: ViewedMessage | null;
  onClose: () => void;
}

const SUMMARY_FIELDS: { key: keyof MimeSummary; label: string }[] = [
  { key: "from", label: "users.deletedVault.viewer.from" },
  { key: "to", label: "users.deletedVault.viewer.to" },
  { key: "subject", label: "users.deletedVault.viewer.subject" },
  { key: "date", label: "users.deletedVault.viewer.date" },
];

function HeaderSummary({ summary }: { summary: MimeSummary }) {
  const { t } = useTranslation();
  const fields = SUMMARY_FIELDS.filter(({ key }) => summary[key] !== undefined);
  if (fields.length === 0) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {fields.map(({ key, label }) => (
        <div key={key} className="contents">
          <dt className="font-medium text-muted-foreground">{t(label)}</dt>
          <dd className="break-all">{summary[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The raw MIME source of a deleted message. Its content is untrusted: it is only ever rendered
 * as text, never parsed as HTML.
 */
export default function DeletedMessageViewer({ viewed, onClose }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const copy = () => {
    navigator.clipboard?.writeText(viewed?.text ?? "")
      .then(() => toast({ title: t("common.copied") }))
      .catch(() => { /* the text stays selectable */ });
  };

  return (
    <Dialog open={viewed !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-3xl" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-all">
            {viewed && t("users.deletedVault.viewer.title", { item: deletedMessageLabel(viewed.message) })}
          </DialogTitle>
        </DialogHeader>
        {viewed && (
          <>
            <HeaderSummary summary={summarizeMime(viewed.text)} />
            <pre
              aria-label={t("users.deletedVault.viewer.source")}
              className="max-h-[60vh] overflow-auto text-xs bg-gray-50 p-3 rounded-md whitespace-pre-wrap break-all"
            >
              {viewed.text}
            </pre>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={copy}>
                <Copy className="w-4 h-4" aria-hidden="true" />
                {t("common.copy")}
              </Button>
              <Button type="button" variant="outline" onClick={() => saveAsEml(viewed.content, viewed.message.messageId)}>
                <Download className="w-4 h-4" aria-hidden="true" />
                {t("users.deletedVault.viewer.download")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
