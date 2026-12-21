"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { KAvatar, KStatusText } from "@/components/kademe-ui";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { UiIcon } from "@/components/ui-icon";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import type { CourseAssignmentEntry } from "@/lib/course-assignment-core";

function errorMessage(status: number, t: ReturnType<typeof interfaceText>): string {
  if (status === 403) return t("Je hebt geen toegang tot deze toewijzingen.", "Bu atamalara erişiminiz yok.");
  if (status === 404) return t("De cursus of het gekozen doel is niet meer beschikbaar.", "Kurs veya seçilen kişi ya da sınıf artık kullanılamıyor.");
  if (status === 409) return t("Publiceer de cursus voordat je die toewijst.", "Kursu atamadan önce yayımlayın.");
  return t("De aanvraag is mislukt. Probeer het opnieuw.", "İstek tamamlanamadı. Tekrar deneyin.");
}

export function CourseAssignments({ courseId }: { courseId: string }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const router = useRouter();
  const endpoint = `/api/organizations/courses/${encodeURIComponent(courseId)}/assignments`;
  const [assignments, setAssignments] = useState<CourseAssignmentEntry[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listRevision, setListRevision] = useState(0);
  const [classes, setClasses] = useState<CourseAssignmentEntry[] | null>(null);
  const [classError, setClassError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [candidates, setCandidates] = useState<CourseAssignmentEntry[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<CourseAssignmentEntry | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const fetchJson = useCallback(async <T,>(url: string, signal: AbortSignal): Promise<{ body?: T; status: number }> => {
    const response = await tenantFetch(url, { signal, cache: "no-store" });
    if (response.status === 401) router.replace("/login");
    if (!response.ok) return { status: response.status };
    return { status: response.status, body: await response.json() as T };
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { status, body } = await fetchJson<{ assignments: CourseAssignmentEntry[] }>(endpoint, controller.signal);
        if (controller.signal.aborted || status === 401) return;
        if (!body) setListError(errorMessage(status, t));
        else setAssignments(body.assignments);
      } catch {
        if (!controller.signal.aborted) setListError(t("De toewijzingen konden niet worden geladen.", "Atamalar yüklenemedi."));
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, fetchJson, listRevision, t]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { status, body } = await fetchJson<{ candidates: CourseAssignmentEntry[] }>(`${endpoint}?${new URLSearchParams({ type: "team", q: "" })}`, controller.signal);
        if (controller.signal.aborted || status === 401) return;
        if (!body) setClassError(errorMessage(status, t));
        else setClasses(body.candidates);
      } catch {
        if (!controller.signal.aborted) setClassError(t("De klassen konden niet worden geladen.", "Sınıflar yüklenemedi."));
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, fetchJson, t]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { status, body } = await fetchJson<{ candidates: CourseAssignmentEntry[] }>(`${endpoint}?${new URLSearchParams({ type: "member", q: search })}`, controller.signal);
        if (controller.signal.aborted || status === 401) return;
        if (!body) setSearchError(errorMessage(status, t));
        else setCandidates(body.candidates);
      } catch {
        if (!controller.signal.aborted) setSearchError(t("De zoekresultaten konden niet worden geladen.", "Arama sonuçları yüklenemedi."));
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, fetchJson, search, t]);

  function refreshList() {
    setListError(null);
    setListRevision((revision) => revision + 1);
  }

  function searchFor(text: string) {
    setSelected("");
    setCandidates(null);
    setSearchError(null);
    setMutationError(null);
    setSearch(text.trim());
  }

  /** Grants or revokes each target in turn; stops at the first failure. Returns whether every change went through. */
  async function updateAssignments(method: "PUT" | "DELETE", targets: CourseAssignmentEntry[], success: string) {
    if (pendingRef.current || targets.length === 0) return false;
    pendingRef.current = true;
    setPending(true);
    setMutationError(null);
    setNotice("");
    let done = 0;
    try {
      for (const target of targets) {
        const response = await tenantFetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: target.type, targetId: target.targetId }),
        });
        if (response.status === 401) {
          router.replace("/login");
          return false;
        }
        if (!response.ok) {
          setMutationError(errorMessage(response.status, t));
          if (done > 0) refreshList();
          return false;
        }
        done += 1;
      }
      setNotice(success);
      refreshList();
      return true;
    } catch {
      setMutationError(t("De wijziging kon niet worden bevestigd. Vernieuw de lijst voordat je het opnieuw probeert.", "Değişiklik doğrulanamadı. Tekrar denemeden önce listeyi yenileyin."));
      refreshList();
      return false;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  const assignedTeams = new Set(assignments?.filter(({ type }) => type === "team").map(({ targetId }) => targetId));
  const assignedMembers = new Set(assignments?.filter(({ type }) => type === "member").map(({ targetId }) => targetId));
  const newClasses = (classes ?? []).filter(({ targetId }) => checked.has(targetId) && !assignedTeams.has(targetId));
  const newLearners = newClasses.reduce((sum, { learnerCount }) => sum + (learnerCount ?? 0), 0);
  const available = candidates?.filter(({ targetId }) => !assignedMembers.has(targetId));
  const selectedTarget = available?.find(({ targetId }) => targetId === selected);

  async function grantClasses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const count = newClasses.length;
    const ok = await updateAssignments("PUT", newClasses, count === 1 ? t("Cursus toegewezen aan 1 klas.", "Kurs 1 sınıfa atandı.")
      : t(`Cursus toegewezen aan ${format(count)} klassen.`, `Kurs ${format(count)} sınıfa atandı.`));
    if (ok) setChecked(new Set());
  }

  async function grantMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedTarget && await updateAssignments("PUT", [selectedTarget], t("Cursus toegewezen.", "Kurs atandı."))) setSelected("");
  }

  function toggle(id: string, on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const loadingAssignments = !listError && assignments === null;
  return (
    <>
      <p className="k-inline-success" role="status" data-empty={notice ? undefined : "true"}>{notice ? <><UiIcon name="checkCircle" />{notice}</> : null}</p>
      <div className="assignment-columns">
        <section className="k-card assignment-panel" aria-labelledby="grant-classes-title">
          <h2 id="grant-classes-title">{t("Aan klassen toewijzen", "Sınıflara ata")}</h2>
          {classError ? <p className="error-message" role="alert">{classError}</p> : null}
          {!classError && (classes === null || loadingAssignments) ? <p role="status">{t("Klassen laden…", "Sınıflar yükleniyor…")}</p> : null}
          {classes?.length === 0 ? <p className="k-muted">{t("Er zijn nog geen klassen. Maak eerst een klas onder Klassen.", "Henüz sınıf yok. Önce Sınıflar altında bir sınıf oluşturun.")}</p> : null}
          {classes?.length && assignments ? (
            <form onSubmit={grantClasses}>
              <fieldset className="assignment-classes" disabled={pending}>
                <legend className="k-visually-hidden">{t("Klassen", "Sınıflar")}</legend>
                {classes.map((item) => {
                  const assigned = assignedTeams.has(item.targetId);
                  const count = item.learnerCount ?? 0;
                  return (
                    <label key={item.targetId} className="assignment-class" data-assigned={assigned ? "true" : undefined}>
                      <input type="checkbox" checked={assigned || checked.has(item.targetId)} disabled={assigned}
                        onChange={(event) => toggle(item.targetId, event.currentTarget.checked)} />
                      <span className="assignment-class-name">{item.name}</span>
                      <span className="assignment-class-meta">{assigned ? t("Al toegewezen", "Zaten atandı")
                        : t(`${format(count)} ${count === 1 ? "leerling" : "leerlingen"}`, `${format(count)} öğrenci`)}</span>
                    </label>
                  );
                })}
              </fieldset>
              {classes.length === 50 ? <p className="k-list-note">{t("De eerste 50 klassen staan hier. Wijs andere klassen toe via hun klaspagina of verfijn je klasnamen.", "İlk 50 sınıf gösteriliyor.")}</p> : null}
              <div className="assignment-explain" aria-live="polite">
                <UiIcon name="info" />
                <p>{newClasses.length === 0
                  ? t("Kies een of meer klassen. Alle leerlingen van die klassen krijgen de cursus in \u201cMijn cursussen\u201d.", "Bir veya daha fazla sınıf seçin. Bu sınıflardaki tüm öğrenciler kursu \u201cKurslarım\u201d bölümünde görür.")
                  : t(`${format(newLearners)} ${newLearners === 1 ? "leerling krijgt" : "leerlingen krijgen"} de cursus in \u201cMijn cursussen\u201d. Wie er al aan begon, houdt zijn voortgang.`,
                    `${format(newLearners)} öğrenci kursu \u201cKurslarım\u201d bölümünde görür. Başlamış olanların ilerlemesi korunur.`)}</p>
              </div>
              <div className="form-actions">
                <button type="submit" className="primary-action ui-action-with-icon" disabled={pending || newClasses.length === 0 || !!listError}>
                  <UiIcon name="check" />
                  {newClasses.length === 0 ? t("Klassen toewijzen", "Sınıflara ata") : newClasses.length === 1 ? t("Toewijzen aan 1 klas", "1 sınıfa ata")
                    : t(`Toewijzen aan ${format(newClasses.length)} klassen`, `${format(newClasses.length)} sınıfa ata`)}
                </button>
              </div>
            </form>
          ) : null}
        </section>
        <section className="k-card assignment-panel" aria-labelledby="grant-member-title">
          <h2 id="grant-member-title">{t("Eén leerling toewijzen", "Tek öğrenci ata")}</h2>
          <p className="k-muted">{t("Voor een leerling die de cursus apart krijgt, los van een klas.", "Kursu sınıftan bağımsız alan bir öğrenci için.")}</p>
          <form className="assignment-search assignment-search-query" role="search" onSubmit={(event) => {
            event.preventDefault();
            searchFor(query);
          }}>
            <div className="form-field">
              <label htmlFor="assignment-query">{t("Zoeken", "Ara")}</label>
              <input id="assignment-query" type="search" maxLength={100} value={query} disabled={pending}
                placeholder={t("Naam of e-mailadres", "Ad veya e-posta")}
                onChange={(event) => setQuery(event.currentTarget.value)} />
            </div>
            <button className="secondary-action ui-icon-action" type="submit" disabled={pending}
              aria-label={t("Zoeken", "Ara")} title={t("Zoeken", "Ara")}><UiIcon name="search" /></button>
          </form>
          {searchError ? <p className="error-message" role="alert">{searchError}</p> : null}
          {!searchError && candidates === null ? <p role="status">{t("Zoekresultaten laden…", "Arama sonuçları yükleniyor…")}</p> : null}
          {available?.length === 0 ? <p className="k-muted">{t("Geen beschikbare resultaten. Probeer een andere zoekterm.", "Sonuç yok. Farklı bir arama terimi deneyin.")}</p> : null}
          {candidates?.length === 50 ? <p className="k-list-note">{t("Verfijn je zoekopdracht om meer resultaten te vinden.", "Daha fazla sonuç için aramanızı daraltın.")}</p> : null}
          <form className="assignment-search" onSubmit={grantMember}>
            <div className="form-field">
              <label id="assignment-target-label" htmlFor="assignment-target">{t("Kies een leerling", "Bir öğrenci seçin")}</label>
              <CourseBuilderSelect id="assignment-target" labelId="assignment-target-label" name="target" value={selected}
                disabled={pending || !assignments || !available?.length}
                options={[
                  { value: "", label: t("Maak een keuze", "Bir seçim yapın") },
                  ...(available ?? []).map(({ targetId, email, name }) => ({
                    value: targetId,
                    label: email && email !== name ? `${name} (${email})` : name,
                  })),
                ]} onValueChange={setSelected} />
            </div>
            <button type="submit" className="primary-action" disabled={pending || !selectedTarget || !assignments || !!listError}>{t("Toewijzen", "Ata")}</button>
          </form>
        </section>
      </div>
      {!revokeTarget && mutationError ? <p className="error-message" role="alert">{mutationError}</p> : null}
      <section className="k-card assignment-panel" aria-labelledby="current-assignments-title">
        <h2 id="current-assignments-title">{t("Huidige toewijzingen", "Mevcut atamalar")}</h2>
        {listError ? (
          <div>
            <p className="error-message" role="alert">{listError}</p>
            <button type="button" className="secondary-action" onClick={refreshList}>{t("Opnieuw laden", "Yeniden yükle")}</button>
          </div>
        ) : null}
        {loadingAssignments ? <p role="status">{t("Toewijzingen laden…", "Atamalar yükleniyor…")}</p> : null}
        {!listError && assignments?.length === 0 ? <p className="k-muted">{t("Deze cursus heeft nog geen toewijzingen.", "Bu kurs henüz atanmadı.")}</p> : null}
        {assignments?.length ? (
          <ul className="assignment-list">
            {assignments.map((item) => (
              <li key={`${item.type}:${item.targetId}`}>
                <span className="k-person-cell">
                  <KAvatar name={item.name} seed={item.targetId} shape={item.type === "team" ? "tile" : "circle"} />
                  <span className="k-person-cell-text">
                    <strong className="k-person-cell-name">{item.name}</strong>
                    <span className="k-person-cell-meta">
                      {item.type === "team" ? t(`Klas · ${format(item.learnerCount ?? 0)} ${item.learnerCount === 1 ? "leerling" : "leerlingen"}`, `Sınıf · ${format(item.learnerCount ?? 0)} öğrenci`) : t("Leerling", "Öğrenci")}
                    </span>
                    {item.email && item.email !== item.name ? <span className="k-person-cell-meta">{item.email}</span> : null}
                  </span>
                </span>
                {!item.active ? <KStatusText status="info" icon="pause">{t("Inactief", "Etkin değil")}</KStatusText> : null}
                <button className="secondary-action" type="button" disabled={pending}
                  aria-label={t(`Toewijzing intrekken voor ${item.name}`, `${item.name} için atamayı kaldır`)}
                  onClick={() => {
                    setMutationError(null);
                    setRevokeTarget(item);
                  }}>{t("Intrekken", "Geri al")}</button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <CourseBuilderDialog open={revokeTarget !== null} title={t("Toewijzing intrekken", "Atamayı geri al")}
        description={revokeTarget ? t(`De toewijzing voor ${revokeTarget.name} wordt ingetrokken. Andere toewijzingen blijven geldig.`, `${revokeTarget.name} için atama kaldırılacak. Diğer atamalar geçerli kalacak.`) : undefined}
        size="confirmation" pending={pending} onClose={() => { setMutationError(null); setRevokeTarget(null); }}>
        {(close) => (
          <>
            {mutationError ? <p className="error-message" role="alert">{mutationError}</p> : null}
            <div className="form-actions">
              <button className="secondary-action" type="button" disabled={pending} onClick={close}>{t("Annuleren", "İptal")}</button>
              <button className="destructive-action" type="button" disabled={pending}
                onClick={async () => {
                  if (revokeTarget && await updateAssignments("DELETE", [revokeTarget], t("Toewijzing ingetrokken.", "Atama geri alındı."))) setRevokeTarget(null);
                }}>{t("Intrekken bevestigen", "Geri almayı onayla")}</button>
            </div>
          </>
        )}
      </CourseBuilderDialog>
    </>
  );
}
