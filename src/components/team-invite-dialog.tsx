"use client";

import { useEffect, useRef, useState } from "react";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "@/components/ui-icon";
import { employeeApiErrorMessage } from "@/lib/employee-management-ui-core";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

type Learner = { id: string; invited: boolean };
type Progress = { done: number; total: number };
type Result = { sent: number; failed: string[]; stopped: string | null };

/** Errors that would repeat for every learner: stop instead of trying the rest of the class. */
const stopCodes = ["invitation_delivery_unavailable", "forbidden", "unauthenticated"];

/**
 * LMS-190 (#269): "Klas uitnodigen". Sends the normal activation invitation to every learner of the class without an
 * account, one after the other, so the rules, the audit log and the limits are those of a single invitation.
 */
export function TeamInviteDialog({ open, teamId, teamName, names, onClose }: {
  open: boolean; teamId: string; teamName: string; names: ReadonlyMap<string, string>; onClose(): void;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const language = useInterfaceLanguage();
  const [learners, setLearners] = useState<Learner[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const running = useRef(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    void tenantFetch(`/api/organizations/teams/${encodeURIComponent(teamId)}/members/without-account`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => null) as { learners?: Learner[] } | null;
        if (!current) return;
        if (response.ok && Array.isArray(body?.learners)) setLearners(body.learners);
        else setLoadError(true);
      })
      .catch(() => { if (current) setLoadError(true); });
    return () => { current = false; };
  }, [open, teamId]);

  const toInvite = learners?.filter((learner) => !learner.invited) ?? [];
  const alreadyInvited = (learners?.length ?? 0) - toInvite.length;

  function close() {
    if (running.current) return;
    setLearners(null);
    setLoadError(false);
    setResult(null);
    onClose();
  }

  async function send() {
    if (running.current) return;
    running.current = true;
    const outcome: Result = { sent: 0, failed: [], stopped: null };
    for (const [index, learner] of toInvite.entries()) {
      setProgress({ done: index, total: toInvite.length });
      try {
        const response = await tenantFetch(`/api/organizations/employees/${encodeURIComponent(learner.id)}/invitation`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
        });
        if (response.ok) { outcome.sent += 1; continue; }
        const body = await response.json().catch(() => null) as { error?: string } | null;
        if (stopCodes.includes(body?.error ?? "")) {
          outcome.stopped = employeeApiErrorMessage(response.status, body, language);
          break;
        }
      } catch {
        // Counted as failed below; the learner can be invited again.
      }
      outcome.failed.push(names.get(learner.id) ?? t("Een leerling", "Bir öğrenci"));
    }
    running.current = false;
    setProgress(null);
    setResult(outcome);
  }

  return (
    <CourseBuilderDialog open={open} size="confirmation" pending={progress !== null} onClose={close}
      title={t("Hele klas uitnodigen", "Tüm sınıfı davet et")}
      description={t("Elke leerling zonder account krijgt een e-mail om een wachtwoord te kiezen. De link werkt 72 uur.", "Hesabı olmayan her öğrenciye parola seçmesi için bir e-posta gider. Bağlantı 72 saat geçerlidir.")}>
      <div className="team-confirmation">
        {loadError ? <p className="error-message" role="alert">{t("De leerlingen konden niet worden geladen. Sluit dit venster en probeer opnieuw.", "Öğrenciler yüklenemedi. Bu pencereyi kapatıp tekrar deneyin.")}</p> : null}
        {!learners && !loadError ? <p role="status">{t("Leerlingen laden…", "Öğrenciler yükleniyor…")}</p> : null}
        {learners && !result && !progress ? (
          <>
            <p>{toInvite.length === 0
              ? t(`In “${teamName}” is niemand die nog een uitnodiging nodig heeft.`, `“${teamName}” sınıfında davet bekleyen kimse yok.`)
              : t(`${toInvite.length} ${toInvite.length === 1 ? "leerling" : "leerlingen"} van “${teamName}” ${toInvite.length === 1 ? "krijgt" : "krijgen"} nu een e-mail.`, `“${teamName}” sınıfından ${toInvite.length} öğrenciye şimdi e-posta gidecek.`)}</p>
            {alreadyInvited > 0 ? <p className="k-muted">{t(`${alreadyInvited} ${alreadyInvited === 1 ? "leerling heeft" : "leerlingen hebben"} al een uitnodiging die nog geldig is en ${alreadyInvited === 1 ? "krijgt" : "krijgen"} geen nieuwe.`, `${alreadyInvited} öğrencinin hâlâ geçerli bir daveti var; onlara yenisi gitmez.`)}</p> : null}
          </>
        ) : null}
        {progress ? <p role="status">{t(`Uitnodiging ${progress.done + 1} van ${progress.total} versturen… Houd dit venster open.`, `${progress.total} davetten ${progress.done + 1}. gönderiliyor… Bu pencereyi açık tut.`)}</p> : null}
        {result ? (
          <div role="status">
            {result.sent > 0 || !result.stopped ? <p>{t(`${result.sent} ${result.sent === 1 ? "uitnodiging" : "uitnodigingen"} verstuurd.`, `${result.sent} davet gönderildi.`)}</p> : null}
            {result.stopped ? <p className="error-message">{result.stopped}</p> : null}
            {result.failed.length > 0 ? <p className="error-message">{t(`Niet gelukt voor: ${result.failed.join(", ")}. Open dit venster later opnieuw om alleen hen te proberen.`, `Gönderilemedi: ${result.failed.join(", ")}. Yalnızca onları denemek için bu pencereyi daha sonra tekrar aç.`)}</p> : null}
          </div>
        ) : null}
        <div className="form-actions">
          <button className="secondary-action" type="button" disabled={progress !== null} onClick={close}>{result ? t("Sluiten", "Kapat") : t("Annuleren", "İptal")}</button>
          {!result && toInvite.length > 0 ? <button className="primary-action ui-action-with-icon" type="button" disabled={progress !== null} onClick={() => void send()}><UiIcon name="mail" />{t("Uitnodigingen versturen", "Davetleri gönder")}</button> : null}
        </div>
      </div>
    </CourseBuilderDialog>
  );
}
