"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/status-badge";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { UiIcon } from "@/components/ui-icon";
import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import type { CourseAssignmentEntry, CourseAssignmentType } from "@/lib/course-assignment-core";

function errorMessage(status: number, t: ReturnType<typeof interfaceText>): string {
  if (status === 403) return t("Je hebt geen toegang tot deze toewijzingen.", "Bu atamalara erişiminiz yok.");
  if (status === 404) return t("De cursus of het gekozen doel is niet meer beschikbaar.", "Kurs veya seçilen kişi ya da ekip artık kullanılamıyor.");
  if (status === 409) return t("Publiceer de cursus voordat je die toewijst.", "Kursu atamadan önce yayımlayın.");
  return t("De aanvraag is mislukt. Probeer het opnieuw.", "İstek tamamlanamadı. Tekrar deneyin.");
}

export function CourseAssignments({ courseId }: { courseId: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const endpoint = `/api/organizations/courses/${encodeURIComponent(courseId)}/assignments`;
  const [assignments, setAssignments] = useState<CourseAssignmentEntry[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listRevision, setListRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ type: CourseAssignmentType; query: string }>({ type: "member", query: "" });
  const [candidates, setCandidates] = useState<CourseAssignmentEntry[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<CourseAssignmentEntry | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await tenantFetch(endpoint, { signal: controller.signal, cache: "no-store" });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) {
          setListError(errorMessage(response.status, t));
          return;
        }
        const body = await response.json() as { assignments: CourseAssignmentEntry[] };
        if (!controller.signal.aborted) setAssignments(body.assignments);
      } catch {
        if (!controller.signal.aborted) setListError(t("De toewijzingen konden niet worden geladen.", "Atamalar yüklenemedi."));
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, listRevision, router, t]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ type: search.type, q: search.query });
    async function load() {
      try {
        const response = await tenantFetch(`${endpoint}?${params}`, { signal: controller.signal, cache: "no-store" });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) {
          setSearchError(errorMessage(response.status, t));
          return;
        }
        const body = await response.json() as { candidates: CourseAssignmentEntry[] };
        if (!controller.signal.aborted) setCandidates(body.candidates);
      } catch {
        if (!controller.signal.aborted) setSearchError(t("De zoekresultaten konden niet worden geladen.", "Arama sonuçları yüklenemedi."));
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, router, search, t]);

  function refreshList() {
    setListError(null);
    setListRevision((revision) => revision + 1);
  }

  function searchFor(type: CourseAssignmentType, text: string) {
    setSelected("");
    setCandidates(null);
    setSearchError(null);
    setMutationError(null);
    setSearch({ type, query: text.trim() });
  }

  async function updateAssignment(method: "PUT" | "DELETE", target: CourseAssignmentEntry) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setMutationError(null);
    setNotice("");
    try {
      const response = await tenantFetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: target.type, targetId: target.targetId }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        setMutationError(errorMessage(response.status, t));
        return;
      }
      setSelected("");
      setRevokeTarget(null);
      setNotice(method === "PUT" ? t("Cursus toegewezen.", "Kurs atandı.") : t("Toewijzing ingetrokken.", "Atama geri alındı."));
      refreshList();
    } catch {
      setMutationError(t("De wijziging kon niet worden bevestigd. Vernieuw de lijst voordat je het opnieuw probeert.", "Değişiklik doğrulanamadı. Tekrar denemeden önce listeyi yenileyin."));
      refreshList();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  const assignedIds = new Set(assignments?.filter(({ type }) => type === search.type).map(({ targetId }) => targetId));
  const available = candidates?.filter(({ targetId }) => !assignedIds.has(targetId));
  const selectedTarget = available?.find(({ targetId }) => targetId === selected);

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedTarget) void updateAssignment("PUT", selectedTarget);
  }

  return (
    <>
      <section className="assignment-panel" aria-labelledby="grant-assignment-title">
        <h2 id="grant-assignment-title">{t("Cursus toewijzen", "Kurs ata")}</h2>
        <form className="assignment-search" onSubmit={(event) => {
          event.preventDefault();
          searchFor(search.type, query);
        }}>
          <div className="form-field">
            <label id="assignment-type-label" htmlFor="assignment-type">{t("Toewijzen aan", "Atanacak kişi veya ekip")}</label>
            <CourseBuilderSelect<CourseAssignmentType> id="assignment-type" labelId="assignment-type-label"
              name="type" value={search.type} disabled={pending} options={[
                { value: "member", label: t("Medewerker", "Çalışan") },
                { value: "team", label: t("Team", "Ekip") },
              ]} onValueChange={(type) => { setQuery(""); searchFor(type, ""); }} />
          </div>
          <div className="form-field">
            <label htmlFor="assignment-query">{t("Zoeken", "Ara")}</label>
            <input id="assignment-query" type="search" maxLength={100} value={query} disabled={pending}
              onChange={(event) => setQuery(event.currentTarget.value)} />
          </div>
          <button className="secondary-action ui-icon-action" type="submit" disabled={pending}
            aria-label={t("Zoeken", "Ara")} title={t("Zoeken", "Ara")}><UiIcon name="search" /></button>
        </form>
        {searchError ? <p className="error-message" role="alert">{searchError}</p> : null}
        {!searchError && candidates === null ? <p role="status">{t("Zoekresultaten laden…", "Arama sonuçları yükleniyor…")}</p> : null}
        {available?.length === 0 ? <p>{t("Geen beschikbare resultaten. Probeer een andere zoekterm.", "Sonuç yok. Farklı bir arama terimi deneyin.")}</p> : null}
        {candidates?.length === 50 ? <p>{t("Verfijn je zoekopdracht om meer resultaten te vinden.", "Daha fazla sonuç için aramanızı daraltın.")}</p> : null}
        <form className="assignment-search" onSubmit={grant}>
          <div className="form-field">
            <label id="assignment-target-label" htmlFor="assignment-target">{search.type === "member" ? t("Kies een medewerker", "Bir çalışan seçin") : t("Kies een team", "Bir ekip seçin")}</label>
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
        {!revokeTarget && mutationError ? <p className="error-message" role="alert">{mutationError}</p> : null}
      </section>
      <section className="assignment-panel" aria-labelledby="current-assignments-title">
        <h2 id="current-assignments-title">{t("Huidige toewijzingen", "Mevcut atamalar")}</h2>
        <p role="status">{notice}</p>
        {listError ? (
          <div>
            <p className="error-message" role="alert">{listError}</p>
            <button type="button" className="secondary-action" onClick={refreshList}>{t("Opnieuw laden", "Yeniden yükle")}</button>
          </div>
        ) : null}
        {!listError && assignments === null ? <p role="status">{t("Toewijzingen laden…", "Atamalar yükleniyor…")}</p> : null}
        {!listError && assignments?.length === 0 ? <p>{t("Deze cursus heeft nog geen toewijzingen.", "Bu kurs henüz atanmadı.")}</p> : null}
        {assignments?.length ? (
          <ul className="assignment-list">
            {assignments.map((item) => (
              <li key={`${item.type}:${item.targetId}`}>
                <div>
                  <strong>{item.name}</strong>
                  <p>{item.type === "team" ? t("Team", "Ekip") : t("Medewerker", "Çalışan")}{!item.active && <> <StatusBadge tone="neutral">{t("Inactief", "Etkin değil")}</StatusBadge></>}</p>
                  {item.email && item.email !== item.name ? <p>{item.email}</p> : null}
                </div>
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
                onClick={() => revokeTarget && void updateAssignment("DELETE", revokeTarget)}>{t("Intrekken bevestigen", "Geri almayı onayla")}</button>
            </div>
          </>
        )}
      </CourseBuilderDialog>
    </>
  );
}
