"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { KFilterBar, KStatusText, type KStatus } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { countAiProposals, filterAiProposals, type AiProposalFilter, type AiProposalKind, type AiProposalStatus, type AiProposalSummary } from "@/lib/ai-proposals-core";
import { aiProposalHref } from "@/lib/ai-workplace-core";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

export function aiProposalKindLabel(kind: AiProposalKind, t: ReturnType<typeof interfaceText>) {
  switch (kind) {
    case "TASK": return t("Opdracht", "Ödev");
    case "TEST": return t("Toets", "Yazılı");
    case "EXAM": return t("Examen", "Sınav");
    case "CROSSWORD": return t("Kruiswoord", "Bulmaca");
    case "COURSE": return t("Cursusopzet", "Kurs taslağı");
    default: return t("Quiz", "Test");
  }
}

const kindIcons: Record<AiProposalKind, UiIconName> = { QUIZ: "quiz", TEST: "trophy", EXAM: "trophy", CROSSWORD: "puzzle", TASK: "pencil", COURSE: "layers" };

function statusView(proposal: AiProposalSummary, t: ReturnType<typeof interfaceText>): { status: KStatus; icon: UiIconName; label: string } {
  const statuses: Record<AiProposalStatus, { status: KStatus; icon: UiIconName; label: string }> = {
    pending: { status: "now", icon: "clock", label: t("Wordt gemaakt", "Hazırlanıyor") },
    review: { status: "warning", icon: "pencil", label: t("Nog nakijken", "Kontrol bekliyor") },
    applied: { status: "done", icon: "checkCircle", label: proposal.lessonTitle ? t(`Toegevoegd aan ${proposal.lessonTitle}`, `${proposal.lessonTitle} dersine eklendi`) : t("Toegevoegd", "Eklendi") },
    course_created: { status: "done", icon: "checkCircle", label: t("Cursus in concept", "Taslak kurs") },
    discarded: { status: "locked", icon: "trash", label: t("Weggegooid", "Silindi") },
    failed: { status: "error", icon: "alert", label: t("Niet gelukt", "Başarısız") },
  };
  return statuses[proposal.status];
}

function when(value: string, language: InterfaceLanguage) {
  return new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "nl-BE", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels",
  }).format(new Date(value));
}

/** v1.6.1 AI-werkplek, tab "Eerder gemaakt" (mockup rij 4). */
export function AiProposalList({ proposals, seesAll }: { proposals: AiProposalSummary[]; seesAll: boolean }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [filter, setFilter] = useState<AiProposalFilter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const counts = countAiProposals(proposals);
  const shown = filterAiProposals(proposals, filter);

  async function discard(id: string) {
    setBusy(id);
    setError("");
    try {
      const response = await tenantFetch(`/api/organizations/ai-generations/${id}/discard`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (response.status === 401) router.replace("/login");
      else if (!response.ok) setError(t("Weggooien is niet gelukt. Vernieuw de pagina.", "Silinemedi. Sayfayı yenileyin."));
      else router.refresh();
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="k-card ai-proposals" aria-labelledby="ai-proposals-title">
      <div className="ai-proposals-head">
        <h2 id="ai-proposals-title">{t("Eerder gemaakt", "Daha önce oluşturulanlar")}</h2>
        <p className="k-muted">{seesAll
          ? t("Alle voorstellen van de school, ook van collega's.", "Okulun tüm önerileri, meslektaşlarınınkiler dahil.")
          : t("Jouw voorstellen.", "Önerileriniz.")}</p>
      </div>
      <KFilterBar label={t("Filter op status", "Duruma göre filtrele")} value={filter} onChange={(value) => setFilter(value as AiProposalFilter)} options={[
        { value: "all", label: t("Alles", "Tümü"), count: counts.all },
        { value: "review", label: t("Nog nakijken", "Kontrol bekliyor"), count: counts.review },
        { value: "applied", label: t("Toegevoegd", "Eklendi"), count: counts.applied },
      ]} />
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {shown.length === 0 ? (
        <p className="k-muted ai-proposals-empty">{proposals.length === 0
          ? t("Er zijn nog geen voorstellen. Maak er een onder Maken.", "Henüz öneri yok. Oluştur sekmesinden bir tane yapın.")
          : t("Geen voorstellen met deze status.", "Bu durumda öneri yok.")}</p>
      ) : (
        <ul className="ai-proposal-list">
          {shown.map((proposal) => {
            const status = statusView(proposal, t);
            const href = proposal.status === "review" ? aiProposalHref(proposal) : null;
            const title = `${aiProposalKindLabel(proposal.kind, t)} · ${proposal.title || t("zonder titel", "başlıksız")}`;
            return (
              <li key={proposal.id} className="ai-proposal">
                <span className="ai-proposal-icon" aria-hidden="true"><UiIcon name={kindIcons[proposal.kind]} /></span>
                <div className="ai-proposal-text">
                  <p className="ai-proposal-title">{title}</p>
                  <p className="k-muted">
                    {[proposal.authorName || t("Oud-collega", "Eski meslektaş"), when(proposal.createdAt, language), proposal.courseTitle].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <KStatusText status={status.status} icon={status.icon}>{status.label}</KStatusText>
                <div className="ai-proposal-actions">
                  {href ? <Link className="secondary-action" href={href} aria-label={`${t("Openen", "Aç")}: ${title}`}>{t("Openen", "Aç")}</Link> : null}
                  {proposal.status === "review" ? (
                    <button type="button" className="secondary-action ui-action-with-icon" disabled={busy !== null} onClick={() => discard(proposal.id)}
                      aria-label={`${t("Weggooien", "Sil")}: ${title}`}>
                      <UiIcon name="trash" />{t("Weggooien", "Sil")}
                    </button>
                  ) : null}
                  {proposal.status === "applied" && proposal.courseId && proposal.lessonId ? (
                    <Link className="secondary-action" href={`/admin/courses/${proposal.courseId}/${proposal.kind === "TASK" ? "tasks" : "quizzes"}/${proposal.lessonId}`}
                      aria-label={`${t("Naar de les", "Derse git")}: ${title}`}>{t("Naar de les", "Derse git")}</Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="k-muted ai-proposals-note">{t("Een voorstel dat je niet toevoegt, blijft 30 dagen staan en verdwijnt dan vanzelf.", "Eklemediğiniz bir öneri 30 gün kalır ve sonra kendiliğinden kaybolur.")}</p>
    </section>
  );
}
