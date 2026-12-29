"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { StatusBadge } from "@/components/status-badge";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import {
  FEEDBACK_LIMITS,
  feedbackCategories,
  feedbackCategoryLabel,
  feedbackPriorities,
  feedbackPriorityLabel,
  feedbackStatuses,
  feedbackStatusLabel,
  feedbackStatusTone,
  feedbackTicketCode,
} from "@/lib/feedback-core";
import {
  feedbackEpicStatuses,
  feedbackNumberQuery,
  type FeedbackEpic,
  type FeedbackQueue,
  type FeedbackQueueFilters,
  type FeedbackTriageEntry,
  type FeedbackTriageTicket,
} from "@/lib/feedback-triage-core";
import { interfaceLocale, interfaceText, organizationRoleLabel, type InterfaceLanguage } from "@/lib/interface-language";
import type { FeedbackEpicStatus, FeedbackPriority, FeedbackStatus } from "@/generated/prisma/enums";

const api = "/api/platform/feedback";

async function send(path: string, method: string, body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  return response;
}

function when(date: Date | string, language: InterfaceLanguage, time = false) {
  return new Intl.DateTimeFormat(interfaceLocale(language), {
    day: "numeric", month: "short", ...(time ? { hour: "2-digit", minute: "2-digit" } : { year: "numeric" }), timeZone: "Europe/Brussels",
  }).format(new Date(date));
}

function PriorityBadge({ priority, language }: { priority: FeedbackPriority | null; language: InterfaceLanguage }) {
  if (!priority) return <span className="tr-muted">—</span>;
  const tone = priority === "URGENT" ? "negative" : priority === "HIGH" ? "warning" : priority === "MEDIUM" ? "info" : "neutral";
  return <StatusBadge tone={tone}>{feedbackPriorityLabel(priority, language)}</StatusBadge>;
}

function epicStatusLabel(status: FeedbackEpicStatus, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return { OPEN: t("Open", "Açık"), IN_PROGRESS: t("Bezig", "Sürüyor"), DONE: t("Klaar", "Tamam") }[status];
}

/** LMS-146: epics, bulk actions, ticket table and ticket dialog of the triage queue. */
export function FeedbackTriageBoard({ language, queue, epics, filters, filterBar, pagination }: {
  language: InterfaceLanguage;
  queue: FeedbackQueue;
  epics: FeedbackEpic[];
  filters: FeedbackQueueFilters;
  filterBar: ReactNode;
  pagination: ReactNode;
}) {
  const t = interfaceText(language);
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [openTicket, setOpenTicket] = useState<string | null>(null);
  const [epicDialog, setEpicDialog] = useState<FeedbackEpic | "new" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [bulkEpic, setBulkEpic] = useState("");
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkPriority, setBulkPriority] = useState("");
  const [pending, setPending] = useState(false);
  const allSelected = queue.tickets.length > 0 && queue.tickets.every((ticket) => selected.includes(ticket.id));

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function bulk(change: Record<string, unknown>, message: string) {
    if (selected.length === 0) return;
    setPending(true);
    const response = await send(`${api}/bulk`, "POST", { ticketIds: selected, ...change });
    setPending(false);
    if (!response?.ok) {
      setToast(t("De bulkwijziging is niet gelukt.", "Toplu değişiklik yapılamadı."));
      return;
    }
    setToast(message);
    setSelected([]);
    router.refresh();
  }

  return (
    <div className="tr-board">
      <section className="tr-panel tr-tickets" aria-labelledby="tr-tickets">
        <div className="tr-panelhead">
          <div>
            <h2 id="tr-tickets">{t("Meldingen", "Bildirimler")}</h2>
            <p>{t(`${queue.total} melding(en) met deze filters`, `Bu filtrelerle ${queue.total} bildirim`)}</p>
          </div>
        </div>
        {filterBar}
        <section className="tr-bulk-panel" aria-labelledby="tr-bulk">
          <h3 id="tr-bulk">{selected.length === 0
            ? t("Selecteer meldingen", "Bildirim seçin")
            : t(`${selected.length} melding(en) geselecteerd`, `${selected.length} bildirim seçildi`)}</h3>
          <p>{t(`Vink tot ${FEEDBACK_LIMITS.bulkMax} meldingen aan in de tabel en koppel ze aan een epic of zet status of prioriteit.`,
            `Tabloda en fazla ${FEEDBACK_LIMITS.bulkMax} bildirim işaretleyin; bir epiğe bağlayın veya durum ya da öncelik belirleyin.`)}</p>
          <div className="tr-bulk">
            <label>
              Epic
              <span>
                <CourseBuilderSelect label="Epic" value={bulkEpic} onValueChange={setBulkEpic} disabled={selected.length === 0}
                  options={[
                    { value: "", label: t("Kies een epic", "Epik seçin") },
                    { value: "none", label: t("Loskoppelen van epic", "Epikten ayır") },
                    ...epics.map((epic) => ({ value: epic.id, label: epic.title })),
                  ]} />
                <button type="button" className="primary-action" disabled={!bulkEpic || pending || selected.length === 0}
                  onClick={() => bulk({ epicId: bulkEpic === "none" ? null : bulkEpic }, t("Epic bijgewerkt.", "Epik güncellendi."))}>{t("Koppelen", "Bağla")}</button>
              </span>
            </label>
            <label>
              {t("Status", "Durum")}
              <span>
                <CourseBuilderSelect label={t("Status", "Durum")} value={bulkStatus} onValueChange={setBulkStatus} disabled={selected.length === 0}
                  options={[
                    { value: "", label: t("Kies een status", "Durum seçin") },
                    ...feedbackStatuses.filter((status) => status !== "DUPLICATE").map((status) => ({ value: status, label: feedbackStatusLabel(status, language) })),
                  ]} />
                <button type="button" className="secondary-action" disabled={!bulkStatus || pending || selected.length === 0}
                  onClick={() => bulk({ status: bulkStatus }, t("Status bijgewerkt.", "Durum güncellendi."))}>{t("Zetten", "Uygula")}</button>
              </span>
            </label>
            <label>
              {t("Prioriteit", "Öncelik")}
              <span>
                <CourseBuilderSelect label={t("Prioriteit", "Öncelik")} value={bulkPriority} onValueChange={setBulkPriority} disabled={selected.length === 0}
                  options={[
                    { value: "", label: t("Kies een prioriteit", "Öncelik seçin") },
                    { value: "none", label: t("Geen prioriteit", "Öncelik yok") },
                    ...feedbackPriorities.map((priority) => ({ value: priority, label: feedbackPriorityLabel(priority, language) })),
                  ]} />
                <button type="button" className="secondary-action" disabled={!bulkPriority || pending || selected.length === 0}
                  onClick={() => bulk({ priority: bulkPriority === "none" ? null : bulkPriority }, t("Prioriteit bijgewerkt.", "Öncelik güncellendi."))}>{t("Zetten", "Uygula")}</button>
              </span>
            </label>
          </div>
        </section>
        <div className="k-data-list tr-data-list">
          <table className="tr-table">
            <thead>
              <tr>
                <th scope="col" className="tr-check">
                  <input type="checkbox" checked={allSelected} aria-label={t("Alles op deze pagina selecteren", "Bu sayfadakilerin hepsini seç")}
                    onChange={(event) => setSelected(event.target.checked ? queue.tickets.map((ticket) => ticket.id).slice(0, FEEDBACK_LIMITS.bulkMax) : [])} />
                </th>
                <th scope="col">{t("Melding", "Bildirim")}</th>
                <th scope="col">{t("Soort", "Tür")}</th>
                <th scope="col">{t("Status", "Durum")}</th>
                <th scope="col">{t("Prioriteit", "Öncelik")}</th>
                <th scope="col">{t("School", "Okul")}</th>
                <th scope="col">Epic</th>
              </tr>
            </thead>
            <tbody>
              {queue.tickets.length === 0 ? (
                <tr><td colSpan={7} className="tr-empty">{t("Geen meldingen met deze filters.", "Bu filtrelerle bildirim yok.")}</td></tr>
              ) : queue.tickets.map((ticket) => (
                <tr key={ticket.id} className={selected.includes(ticket.id) ? "tr-row-selected" : undefined}>
                  <td className="tr-check" data-column="select">
                    <input type="checkbox" checked={selected.includes(ticket.id)} aria-label={t(`Selecteer ${feedbackTicketCode(ticket.number)}`, `${feedbackTicketCode(ticket.number)} seç`)}
                      onChange={(event) => setSelected((current) => event.target.checked ? [...current, ticket.id] : current.filter((id) => id !== ticket.id))} />
                  </td>
                  <td data-column="title">
                    <button type="button" className="tr-ticketlink" onClick={() => setOpenTicket(ticket.id)}>{ticket.title}</button>
                    <small>
                      {feedbackTicketCode(ticket.number)} · {ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı")}
                      {ticket.attachmentCount ? ` · ${ticket.attachmentCount} ${t("screenshot(s)", "görüntü")}` : ""}
                      {ticket.duplicateOfNumber ? ` · ${t("duplicaat van", "kopyası:")} ${feedbackTicketCode(ticket.duplicateOfNumber)}` : ""}
                      {` · ${t("bijgewerkt", "güncellendi")} ${when(ticket.updatedAt, language)}`}
                    </small>
                  </td>
                  <td data-label={t("Soort", "Tür")}><span className="fb-badge">{feedbackCategoryLabel(ticket.category, language)}</span></td>
                  <td data-label={t("Status", "Durum")}><StatusBadge tone={feedbackStatusTone(ticket.status)}>{feedbackStatusLabel(ticket.status, language)}</StatusBadge></td>
                  <td data-label={t("Prioriteit", "Öncelik")}><PriorityBadge priority={ticket.priority} language={language} /></td>
                  <td data-label={t("School", "Okul")}>{ticket.organizationName}</td>
                  <td data-label="Epic">{ticket.epicTitle ?? <span className="tr-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagination}
      </section>

      <section className="tr-panel tr-epics-panel" aria-labelledby="tr-epics">
        <div className="tr-panelhead">
          <div>
            <h2 id="tr-epics">Epics</h2>
            <p>{t("Groepeer meldingen die samen worden opgelost.", "Birlikte çözülecek bildirimleri gruplayın.")}</p>
          </div>
          <button type="button" className="secondary-action" onClick={() => setEpicDialog("new")}>＋ Epic</button>
        </div>
        {epics.length === 0 ? <p className="tr-empty">{t("Nog geen epics.", "Henüz epik yok.")}</p> : (
          <ul className="tr-epics">
            {epics.map((epic) => (
              <li key={epic.id} className={filters.epicId === epic.id ? "tr-selected" : undefined}>
                <a href={`/feedback?epic=${epic.id}`}>
                  <span className="tr-epic-name">{epic.title}<small>{t(`${epic.closedCount} van ${epic.ticketCount} afgesloten`, `${epic.ticketCount} içinden ${epic.closedCount} kapandı`)}</small></span>
                  <meter min={0} max={Math.max(epic.ticketCount, 1)} value={epic.closedCount} aria-label={t("Voortgang", "İlerleme")} />
                  <StatusBadge tone={epic.status === "DONE" ? "positive" : epic.status === "IN_PROGRESS" ? "info" : "neutral"}>{epicStatusLabel(epic.status, language)}</StatusBadge>
                </a>
                <button type="button" className="tr-link" onClick={() => setEpicDialog(epic)} aria-label={t(`Epic ${epic.title} bewerken`, `${epic.title} epiğini düzenle`)}>{t("Bewerken", "Düzenle")}</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {openTicket ? <TriageTicketDialog ticketId={openTicket} epics={epics} language={language} onClose={() => setOpenTicket(null)}
        onChanged={(message) => { setToast(message); router.refresh(); }} /> : null}
      {epicDialog ? <EpicDialog epic={epicDialog === "new" ? null : epicDialog} language={language} onClose={() => setEpicDialog(null)}
        onSaved={(message) => { setEpicDialog(null); setToast(message); router.refresh(); }} /> : null}
      <div className="tr-toast" role="status">{toast}</div>
    </div>
  );
}

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const close = () => { ref.current?.close(); onClose(); };
  return { ref, close };
}

function EpicDialog({ epic, language, onClose, onSaved }: { epic: FeedbackEpic | null; language: InterfaceLanguage; onClose(): void; onSaved(message: string): void }) {
  const t = interfaceText(language);
  const { ref, close } = useModal(onClose);
  const titleId = useId();
  const [title, setTitle] = useState(epic?.title ?? "");
  const [description, setDescription] = useState(epic?.description ?? "");
  const [status, setStatus] = useState<FeedbackEpicStatus>(epic?.status ?? "OPEN");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await send(epic ? `${api}/epics/${epic.id}` : `${api}/epics`, epic ? "PATCH" : "POST", { title, description: description || null, status });
    if (!response?.ok) { setError(t("Opslaan is niet gelukt.", "Kaydedilemedi.")); return; }
    ref.current?.close();
    onSaved(epic ? t("Epic opgeslagen.", "Epik kaydedildi.") : t("Epic gemaakt.", "Epik oluşturuldu."));
  }

  return (
    <dialog ref={ref} className="fb-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="fb-dialog-body" onSubmit={submit}>
        <div className="fb-dialoghead">
          <h2 id={titleId}>{epic ? t("Epic bewerken", "Epiği düzenle") : t("Nieuwe epic", "Yeni epik")}</h2>
          <button type="button" className="fb-close" onClick={close} aria-label={t("Sluiten", "Kapat")}>×</button>
        </div>
        <div className="fb-fields">
          <label className="fb-wide">{t("Naam", "Ad")}<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} /></label>
          <label className="fb-wide">{t("Omschrijving (optioneel)", "Açıklama (isteğe bağlı)")}<textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} /></label>
          <label>{t("Status", "Durum")}
            <CourseBuilderSelect label={t("Status", "Durum")} value={status} onValueChange={setStatus}
              options={feedbackEpicStatuses.map((value) => ({ value, label: epicStatusLabel(value, language) }))} />
          </label>
        </div>
        {error ? <p className="fb-error" role="alert">{error}</p> : null}
        <div className="fb-dialogfoot">
          <button type="button" onClick={close}>{t("Annuleren", "İptal")}</button>
          <button type="submit" className="fb-primary">{t("Opslaan", "Kaydet")}</button>
        </div>
      </form>
    </dialog>
  );
}

function entryText(entry: FeedbackTriageEntry, language: InterfaceLanguage, epics: FeedbackEpic[]) {
  const t = interfaceText(language);
  const from = entry.fromValue;
  const to = entry.toValue;
  switch (entry.kind) {
    case "STATUS_CHANGE": return t(`Status: ${from ? feedbackStatusLabel(from as FeedbackStatus, language) : "—"} → ${to ? feedbackStatusLabel(to as FeedbackStatus, language) : "—"}`,
      `Durum: ${from ? feedbackStatusLabel(from as FeedbackStatus, language) : "—"} → ${to ? feedbackStatusLabel(to as FeedbackStatus, language) : "—"}`);
    case "PRIORITY_CHANGE": return t(`Prioriteit: ${from ? feedbackPriorityLabel(from as FeedbackPriority, language) : "geen"} → ${to ? feedbackPriorityLabel(to as FeedbackPriority, language) : "geen"}`,
      `Öncelik: ${from ? feedbackPriorityLabel(from as FeedbackPriority, language) : "yok"} → ${to ? feedbackPriorityLabel(to as FeedbackPriority, language) : "yok"}`);
    case "CATEGORY_CHANGE": return t(`Soort: ${feedbackCategoryLabel(from as never, language)} → ${feedbackCategoryLabel(to as never, language)}`,
      `Tür: ${feedbackCategoryLabel(from as never, language)} → ${feedbackCategoryLabel(to as never, language)}`);
    case "EPIC_CHANGE": return t(`Epic: ${from ?? "geen"} → ${to ?? "geen"}`, `Epik: ${from ?? "yok"} → ${to ?? "yok"}`);
    case "DUPLICATE": return t(`Gemarkeerd als duplicaat van ${feedbackTicketCode(Number(to))}`, `${feedbackTicketCode(Number(to))} kopyası olarak işaretlendi`);
    default: void epics; return entry.body;
  }
}

function TriageTicketDialog({ ticketId, epics, language, onClose, onChanged }: {
  ticketId: string;
  epics: FeedbackEpic[];
  language: InterfaceLanguage;
  onClose(): void;
  onChanged(message: string): void;
}) {
  const t = interfaceText(language);
  const { ref, close } = useModal(onClose);
  const titleId = useId();
  const [ticket, setTicket] = useState<FeedbackTriageTicket | null>(null);
  const [failed, setFailed] = useState(false);
  const [duplicateOf, setDuplicateOf] = useState("");
  const [note, setNote] = useState("");
  const [internal, setInternal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${api}/${ticketId}`).then(async (response) => {
      if (!response.ok) throw new Error();
      const body = await response.json() as { ticket: FeedbackTriageTicket };
      if (!cancelled) setTicket(body.ticket);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [ticketId]);

  async function change(body: Record<string, unknown>, message: string) {
    setPending(true);
    setError(null);
    const response = await send(`${api}/${ticketId}`, "PATCH", body);
    setPending(false);
    if (!response?.ok) {
      const code = response ? (await response.json().catch(() => ({}))).error : null;
      setError(code === "invalid_duplicate" ? t("Dat ticket bestaat niet, is deze melding zelf of zou een rondje maken.", "Bu bildirim yok, aynı bildirim veya döngü oluşturur.")
        : code === "needs_lesson" ? t("Fout in lesinhoud kan alleen bij een melding met een les.", "Ders içeriği hatası yalnızca dersli bildirimde olabilir.")
          : t("Wijzigen is niet gelukt.", "Değiştirilemedi."));
      return;
    }
    const updated = await response.json() as { ticket: FeedbackTriageTicket };
    setTicket(updated.ticket);
    onChanged(message);
  }

  async function markDuplicate(event: FormEvent) {
    event.preventDefault();
    const number = feedbackNumberQuery(duplicateOf.trim());
    if (number === null) { setError(t("Geef een ticketnummer, bv. KD-0042.", "Bir bildirim numarası girin, örn. KD-0042.")); return; }
    const search = await fetch(`${api}?q=KD-${number}`).then((response) => response.ok ? response.json() as Promise<FeedbackQueue> : null).catch(() => null);
    const original = search?.tickets.find((item) => item.number === number);
    if (!original) { setError(t(`${feedbackTicketCode(number)} bestaat niet.`, `${feedbackTicketCode(number)} bulunamadı.`)); return; }
    await change({ status: "DUPLICATE", duplicateOfId: original.id }, t("Gemarkeerd als duplicaat.", "Mükerrer olarak işaretlendi."));
    setDuplicateOf("");
  }

  async function comment(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) return;
    setPending(true);
    const response = await send(`${api}/${ticketId}/comments`, "POST", { body: note, internal });
    setPending(false);
    if (!response?.ok) { setError(t("Opslaan is niet gelukt.", "Kaydedilemedi.")); return; }
    const { entry } = await response.json() as { entry: FeedbackTriageEntry };
    setTicket((current) => current ? { ...current, timeline: [...current.timeline, entry] } : current);
    setNote("");
    onChanged(internal ? t("Interne notitie opgeslagen.", "İç not kaydedildi.") : t("Reactie verstuurd.", "Yanıt gönderildi."));
  }

  async function remove() {
    const response = await send(`${api}/${ticketId}`, "DELETE");
    if (!response?.ok) { setError(t("Verwijderen is niet gelukt.", "Silinemedi.")); return; }
    ref.current?.close();
    onClose();
    onChanged(t("Melding verwijderd.", "Bildirim silindi."));
  }

  return (
    <dialog ref={ref} className="fb-dialog tr-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="fb-dialog-body">
        <div className="fb-dialoghead">
          <div>
            <h2 id={titleId}>{ticket ? `${feedbackTicketCode(ticket.number)} · ${ticket.title}` : t("Melding", "Bildirim")}</h2>
            {ticket ? <p>{ticket.organizationName} · {ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı")}
              {ticket.authorRole ? ` (${organizationRoleLabel(ticket.authorRole, language)})` : ticket.authorName ? ` (${t("platformbeheerder", "platform yöneticisi")})` : ""}
              {ticket.authorEmail ? ` · ${ticket.authorEmail}` : ""} · {when(ticket.createdAt, language, true)}</p> : null}
          </div>
          <button type="button" className="fb-close" onClick={close} aria-label={t("Sluiten", "Kapat")}>×</button>
        </div>
        {failed ? <p className="fb-error" role="alert">{t("Deze melding kon niet geladen worden.", "Bu bildirim yüklenemedi.")}</p> : null}
        {!ticket && !failed ? <p className="tr-muted">{t("Laden…", "Yükleniyor…")}</p> : null}
        {ticket ? (
          <>
            <div className="fb-fields">
              <label>{t("Status", "Durum")}
                <CourseBuilderSelect label={t("Status", "Durum")} value={ticket.status} disabled={pending}
                  options={feedbackStatuses.map((status) => ({ value: status, label: feedbackStatusLabel(status, language) }))}
                  onValueChange={(status) => {
                    if (status === ticket.status) return;
                    if (status === "DUPLICATE") { setError(t("Gebruik hieronder 'Markeer als duplicaat van'.", "Aşağıdaki 'Kopyası olarak işaretle' alanını kullanın.")); return; }
                    void change({ status }, t("Status bijgewerkt.", "Durum güncellendi."));
                  }} />
              </label>
              <label>{t("Prioriteit", "Öncelik")}
                <CourseBuilderSelect label={t("Prioriteit", "Öncelik")} value={ticket.priority ?? ""} disabled={pending}
                  options={[{ value: "", label: t("Geen", "Yok") }, ...feedbackPriorities.map((priority) => ({ value: priority, label: feedbackPriorityLabel(priority, language) }))]}
                  onValueChange={(priority) => { if (priority !== (ticket.priority ?? "")) void change({ priority: priority || null }, t("Prioriteit bijgewerkt.", "Öncelik güncellendi.")); }} />
              </label>
              <label>{t("Soort", "Tür")}
                <CourseBuilderSelect label={t("Soort", "Tür")} value={ticket.category} disabled={pending}
                  options={feedbackCategories.map((category) => ({ value: category, label: feedbackCategoryLabel(category, language) }))}
                  onValueChange={(category) => { if (category !== ticket.category) void change({ category }, t("Soort bijgewerkt.", "Tür güncellendi.")); }} />
              </label>
              <label>Epic
                <CourseBuilderSelect label="Epic" value={ticket.epicId ?? ""} disabled={pending}
                  options={[{ value: "", label: t("Geen epic", "Epik yok") }, ...epics.map((epic) => ({ value: epic.id, label: epic.title }))]}
                  onValueChange={(epicId) => { if (epicId !== (ticket.epicId ?? "")) void change({ epicId: epicId || null }, t("Epic bijgewerkt.", "Epik güncellendi.")); }} />
              </label>
            </div>

            <form className="tr-duplicate" onSubmit={markDuplicate}>
              <label>{ticket.status === "DUPLICATE" && ticket.duplicateOfId
                ? t("Duplicaat — wijzig het origineel", "Mükerrer — orijinali değiştir")
                : t("Markeer als duplicaat van", "Kopyası olarak işaretle")}
                <span>
                  <input value={duplicateOf} onChange={(event) => setDuplicateOf(event.target.value)} placeholder="KD-0042" />
                  <button type="submit" disabled={pending || !duplicateOf.trim()}>{t("Markeren", "İşaretle")}</button>
                </span>
              </label>
              {ticket.duplicates.length ? <p className="tr-muted">{t("Duplicaten hiervan:", "Bunun kopyaları:")} {ticket.duplicates.map((item) => feedbackTicketCode(item.number)).join(", ")}</p> : null}
            </form>
            {error ? <p className="fb-error" role="alert">{error}</p> : null}

            <div className="tr-detail">
              <h3>{t("Beschrijving", "Açıklama")}</h3>
              <p>{ticket.description}</p>
              {ticket.stepsToReproduce ? <><h3>{t("Stappen", "Adımlar")}</h3><p>{ticket.stepsToReproduce}</p></> : null}
              {ticket.expected ? <><h3>{t("Verwacht", "Beklenen")}</h3><p>{ticket.expected}</p></> : null}
              {ticket.actual ? <><h3>{t("Gebeurd", "Olan")}</h3><p>{ticket.actual}</p></> : null}
              {ticket.courseTitle || ticket.lessonTitle ? <><h3>{t("Cursus en les", "Kurs ve ders")}</h3><p>{[ticket.courseTitle, ticket.lessonTitle].filter(Boolean).join(" › ")}</p></> : null}
              <h3>{t("Context", "Bağlam")}</h3>
              <p className="tr-muted">{[ticket.context.pagePath, ticket.context.viewport, ticket.context.appVersion, ticket.context.language, ticket.context.theme].filter(Boolean).join(" · ") || "—"}</p>
              {ticket.context.userAgent ? <p className="tr-muted tr-small">{ticket.context.userAgent}</p> : null}
              {ticket.attachments.length ? (
                <>
                  <h3>{t("Screenshots", "Ekran görüntüleri")}</h3>
                  <ul className="fb-gallery">
                    {ticket.attachments.map((attachment) => {
                      const src = `${api}/${ticket.id}/attachments/${attachment.id}`;
                      return (
                        <li key={attachment.id}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- private image served by an authenticated route */}
                          <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={attachment.name} loading="lazy" /></a>
                          <small>{attachment.name}</small>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : null}
            </div>

            <h3 className="tr-subhead">{t("Tijdlijn", "Zaman çizelgesi")}</h3>
            <ol className="fb-timeline tr-timeline">
              {ticket.timeline.length === 0 ? <li className="fb-event"><p>{t("Nog niets gebeurd.", "Henüz bir şey olmadı.")}</p></li> : null}
              {ticket.timeline.map((entry) => (
                <li key={entry.id} className={entry.kind === "INTERNAL_NOTE" ? "fb-internal" : entry.kind === "COMMENT" ? undefined : "fb-event"}>
                  <header>
                    <strong>{entry.authorIsPlatformAdmin ? t("Jij", "Siz") : entry.authorName ?? t("Systeem", "Sistem")}{entry.kind === "INTERNAL_NOTE" ? ` · ${t("intern", "iç not")}` : ""}</strong>
                    <time>{when(entry.createdAt, language, true)}</time>
                  </header>
                  <p>{entryText(entry, language, epics)}</p>
                </li>
              ))}
            </ol>
            <form className="fb-comment tr-comment" onSubmit={comment}>
              <label className="fb-label" htmlFor={`note-${ticket.id}`}>{internal ? t("Interne notitie", "İç not") : t("Reactie aan de indiener", "Bildirene yanıt")}</label>
              <textarea id={`note-${ticket.id}`} rows={3} value={note} onChange={(event) => setNote(event.target.value)} maxLength={FEEDBACK_LIMITS.commentMax} />
              <div className="tr-comment-row">
                <label className="fb-tick"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} />{t("Alleen voor mij (interne notitie)", "Yalnızca benim için (iç not)")}</label>
                <button type="submit" className="fb-primary" disabled={pending || !note.trim()}>{internal ? t("Notitie opslaan", "Notu kaydet") : t("Reageren", "Yanıtla")}</button>
              </div>
            </form>

            <div className="fb-dialogfoot tr-danger">
              {confirmDelete ? (
                <>
                  <span>{t("Melding met screenshots en tijdlijn definitief verwijderen?", "Bildirim, görüntüler ve zaman çizelgesiyle kalıcı olarak silinsin mi?")}</span>
                  <button type="button" onClick={() => setConfirmDelete(false)}>{t("Nee", "Hayır")}</button>
                  <button type="button" className="tr-delete" onClick={remove}>{t("Ja, verwijderen", "Evet, sil")}</button>
                </>
              ) : <button type="button" className="tr-delete-link" onClick={() => setConfirmDelete(true)}>{t("Melding verwijderen", "Bildirimi sil")}</button>}
            </div>
          </>
        ) : null}
      </div>
    </dialog>
  );
}
