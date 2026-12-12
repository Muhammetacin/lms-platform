"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import { FEEDBACK_LIMITS } from "@/lib/feedback-core";
import { checkScreenshot } from "@/lib/feedback-client";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

/** LMS-145: the submitter reacts on the own report. */
export function FeedbackCommentForm({ ticketId }: { ticketId: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setPending(true);
    setError(null);
    const response = await tenantFetch(`/api/feedback/${ticketId}/comments`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }),
    }).catch(() => null);
    setPending(false);
    if (!response?.ok) {
      setError(t("Je reactie kon niet worden opgeslagen.", "Yanıtınız kaydedilemedi."));
      return;
    }
    setBody("");
    router.refresh();
  }

  return (
    <form className="fb-comment" onSubmit={submit}>
      <label className="fb-label" htmlFor={`comment-${ticketId}`}>{t("Reactie toevoegen", "Yanıt ekle")}</label>
      <textarea id={`comment-${ticketId}`} rows={3} value={body} maxLength={FEEDBACK_LIMITS.commentMax} onChange={(event) => setBody(event.target.value)} />
      {error ? <p className="fb-error" role="alert">{error}</p> : null}
      <div><button type="submit" className="fb-primary" disabled={pending || !body.trim()}>{pending ? t("Opslaan…", "Kaydediliyor…") : t("Reageren", "Yanıtla")}</button></div>
    </form>
  );
}

/** LMS-145: the submitter adds or removes screenshots while the report is open. */
export function FeedbackAttachmentControls({ ticketId, count, attachmentId, attachmentName }: {
  ticketId: string;
  count: number;
  attachmentId?: string;
  attachmentName?: string;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (attachmentId) {
    return (
      <button type="button" className="fb-link" disabled={pending} onClick={async () => {
        setPending(true);
        const response = await tenantFetch(`/api/feedback/${ticketId}/attachments/${attachmentId}`, { method: "DELETE", headers: { "Content-Type": "application/json" } }).catch(() => null);
        setPending(false);
        if (response?.ok) router.refresh();
      }} aria-label={t(`Verwijder ${attachmentName ?? "screenshot"}`, `${attachmentName ?? "ekran görüntüsü"} kaldır`)}>
        {t("Verwijderen", "Kaldır")}
      </button>
    );
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setPending(true);
    setNotice(null);
    let added = 0;
    for (const file of files) {
      const check = checkScreenshot(file, count + added);
      if (!check.ok) {
        setNotice(check.reason === "count"
          ? t(`Maximaal ${FEEDBACK_LIMITS.attachmentsPerTicket} screenshots per melding.`, `Bildirim başına en fazla ${FEEDBACK_LIMITS.attachmentsPerTicket} ekran görüntüsü.`)
          : t("Alleen PNG, JPEG of WEBP tot 5 MB.", "Yalnızca 5 MB'a kadar PNG, JPEG veya WEBP."));
        if (check.reason === "count") break;
        continue;
      }
      const response = await tenantFetch(`/api/feedback/${ticketId}/attachments?name=${encodeURIComponent(file.name)}`, {
        method: "POST", headers: { "Content-Type": file.type }, body: file,
      }).catch(() => null);
      if (response?.ok) added += 1;
      else setNotice(t("Een screenshot kon niet worden opgeslagen.", "Bir ekran görüntüsü kaydedilemedi."));
    }
    setPending(false);
    if (added) router.refresh();
  }

  if (count >= FEEDBACK_LIMITS.attachmentsPerTicket) return null;
  return (
    <div>
      <button type="button" disabled={pending} onClick={() => inputRef.current?.click()}>
        {pending ? t("Uploaden…", "Yükleniyor…") : t("Screenshot toevoegen", "Ekran görüntüsü ekle")}
      </button>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
        onChange={(event) => { void upload(event.target.files); event.target.value = ""; }} />
      {notice ? <p className="fb-notice" role="alert">{notice}</p> : null}
    </div>
  );
}
