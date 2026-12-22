"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { aiErrorText, type AiQuizPanelProps } from "@/components/ai-quiz-authoring";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "./ui-icon.ts";
import { AI_QUIZ_MAX_SOURCES, type AiQuizDifficulty, type AiQuizLanguage } from "@/lib/ai-quiz-core";
import {
  AI_TASK_MAX_FOCUS_CHARACTERS,
  TASK_CRITERION_MAX_CHARACTERS,
  TASK_MAX_CRITERIA,
  parseAiTaskRequest,
  parseTaskDraft,
  type TaskAuthoringAddress,
  type TaskDraft,
} from "@/lib/ai-task-core";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

export type AiTaskDraft = TaskDraft & { generationId: string };
type Draft = AiTaskDraft;
type CriterionField = { key: number; text: string };

function AiTaskPanel({ panel, address, onDraft, interfaceLanguage }: {
  panel: AiQuizPanelProps;
  address: TaskAuthoringAddress;
  onDraft(draft: Draft): void;
  interfaceLanguage: InterfaceLanguage;
}) {
  const t = interfaceText(interfaceLanguage);
  const router = useRouter();
  const usable = panel.sources.filter((source) => source.kind !== "unsupported");
  const [selected, setSelected] = useState<string[]>(() => usable.slice(0, AI_QUIZ_MAX_SOURCES).map(({ id }) => id));
  const [difficulty, setDifficulty] = useState<AiQuizDifficulty>("medium");
  const [language, setLanguage] = useState<AiQuizLanguage>(interfaceLanguage);
  const [focus, setFocus] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (!panel.available) {
    return (
      <p className="ai-quiz-unavailable">
        {panel.reason === "not_configured"
          ? t("Taak maken met AI is nog niet beschikbaar: de AI-koppeling is niet ingesteld op de server.", "Yapay zekâ ile görev oluşturma henüz kullanılamıyor: yapay zekâ bağlantısı sunucuda ayarlanmadı.")
          : t("Taak maken met AI is uitgeschakeld. Alleen de platformbeheerder kan dit voor de school aanzetten.", "Yapay zekâ ile görev oluşturma devre dışı. Bunu okul için yalnızca platform yöneticisi açabilir.")}
      </p>
    );
  }

  if (usable.length === 0) {
    return (
      <p className="ai-quiz-unavailable">
        {t("Deze cursus heeft nog geen tekst- of pdf-lessen waaruit de AI een taak kan maken.", "Bu kursta yapay zekânın görev oluşturabileceği metin veya PDF dersi henüz yok.")}
      </p>
    );
  }

  function toggle(id: string, checked: boolean) {
    setError("");
    setSelected((current) => checked ? [...current, id] : current.filter((value) => value !== id));
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const request = parseAiTaskRequest({ sourceLessonIds: selected, difficulty, language, focus });
    if (!request) {
      setError(t(
        `Kies 1 tot ${AI_QUIZ_MAX_SOURCES} lessen. Het aandachtspunt is hoogstens ${AI_TASK_MAX_FOCUS_CHARACTERS} tekens.`,
        `1 ile ${AI_QUIZ_MAX_SOURCES} arasında ders seçin. Odak noktası en fazla ${AI_TASK_MAX_FOCUS_CHARACTERS} karakter olabilir.`,
      ));
      return;
    }
    setError("");
    setPending(true);
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/tasks/${address.lessonId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const body = await response.json().catch(() => ({})) as { error?: string; generationId?: string } & Partial<TaskDraft>;
      if (!response.ok || !body.generationId || typeof body.instructions !== "string" || !Array.isArray(body.criteria)) {
        setError(aiErrorText(body.error ?? "", t, "task"));
        return;
      }
      onDraft({ generationId: body.generationId, instructions: body.instructions, criteria: body.criteria });
    } catch {
      setError(aiErrorText("", t, "task"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="ai-quiz-form" onSubmit={generate} noValidate>
      <fieldset disabled={pending}>
        <legend>{t("Lessen als bron", "Kaynak dersler")}</legend>
        <ul className="ai-quiz-sources">
          {panel.sources.map((source) => {
            const unsupported = source.kind === "unsupported";
            const checked = selected.includes(source.id);
            return (
              <li key={source.id}>
                <label>
                  <input type="checkbox" checked={checked} disabled={unsupported || (!checked && selected.length >= AI_QUIZ_MAX_SOURCES)}
                    onChange={(event) => toggle(source.id, event.currentTarget.checked)} />
                  <span>{source.title}</span>
                  <small>
                    {source.moduleTitle} · {source.kind === "pdf" ? "PDF" : source.kind === "text" ? t("Tekst", "Metin")
                      : t("niet bruikbaar (alleen tekst en pdf)", "kullanılamaz (yalnızca metin ve PDF)")}
                  </small>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="ai-quiz-options">
        <div className="form-field">
          <label htmlFor="ai-task-difficulty">{t("Moeilijkheid", "Zorluk")}</label>
          <select id="ai-task-difficulty" value={difficulty} disabled={pending}
            onChange={(event) => setDifficulty(event.currentTarget.value as AiQuizDifficulty)}>
            <option value="easy">{t("Eenvoudig", "Kolay")}</option>
            <option value="medium">{t("Gemiddeld", "Orta")}</option>
            <option value="hard">{t("Moeilijk", "Zor")}</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ai-task-language">{t("Taal van de taak", "Görevin dili")}</label>
          <select id="ai-task-language" value={language} disabled={pending}
            onChange={(event) => setLanguage(event.currentTarget.value as AiQuizLanguage)}>
            <option value="nl">Nederlands</option>
            <option value="tr">Türkçe</option>
          </select>
        </div>
      </div>
      <div className="form-field">
        <label htmlFor="ai-task-focus">{t("Aandachtspunt (optioneel)", "Odak noktası (isteğe bağlı)")}</label>
        <textarea id="ai-task-focus" rows={2} maxLength={AI_TASK_MAX_FOCUS_CHARACTERS} value={focus} disabled={pending}
          placeholder={t("Bijvoorbeeld: laat de leerling een eigen voorbeeld uitwerken.", "Örneğin: öğrenci kendi örneğini hazırlasın.")}
          onChange={(event) => { setError(""); setFocus(event.currentTarget.value); }} />
      </div>
      <p className="ai-quiz-help">
        {t(
          "Alleen de inhoud van de gekozen lessen en je aandachtspunt gaan naar de AI, nooit gegevens van leerlingen. Het concept komt in de velden hieronder; niets wordt opgeslagen tot jij op Taak opslaan klikt.",
          "Yapay zekâya yalnızca seçilen derslerin içeriği ve odak noktanız gönderilir, öğrenci bilgileri asla gönderilmez. Taslak aşağıdaki alanlara gelir; siz Görevi kaydet'e tıklayana kadar hiçbir şey kaydedilmez.",
        )}
      </p>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <p className="ai-quiz-status" role="status">
        {pending ? t("De AI maakt een concept… Dit kan tot een minuut duren.", "Yapay zekâ bir taslak hazırlıyor… Bu bir dakika kadar sürebilir.") : ""}
      </p>
      <div>
        <button type="submit" className="primary-action" disabled={pending}>
          {pending ? t("Bezig…", "Hazırlanıyor…") : t("Concept maken", "Taslak oluştur")}
        </button>
      </div>
    </form>
  );
}

function TaskEditor({ address, initial, aiGenerationId }: {
  address: TaskAuthoringAddress;
  initial: TaskDraft;
  aiGenerationId: string | null;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const router = useRouter();
  const [instructions, setInstructions] = useState(initial.instructions);
  const [criteria, setCriteria] = useState<CriterionField[]>(() => initial.criteria.map((text, key) => ({ key, text })));
  const nextKey = useRef(initial.criteria.length);
  const [generationId, setGenerationId] = useState(aiGenerationId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function changed() {
    setError("");
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const body = {
      instructions,
      criteria: criteria.map(({ text }) => text.trim()).filter(Boolean),
      ...(generationId ? { aiGenerationId: generationId } : {}),
    };
    if (!parseTaskDraft(body)) {
      setError(t(
        `Vul de taakinstructies in. Elk criterium is hoogstens ${TASK_CRITERION_MAX_CHARACTERS} tekens, met hoogstens ${TASK_MAX_CRITERIA} criteria.`,
        `Görev talimatlarını girin. Her ölçüt en fazla ${TASK_CRITERION_MAX_CHARACTERS} karakter olabilir, en fazla ${TASK_MAX_CRITERIA} ölçüt.`,
      ));
      return;
    }
    setPending(true);
    changed();
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/tasks/${address.lessonId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(result.error === "invalid_task"
          ? t("De taak kon niet worden opgeslagen. Controleer de velden.", "Görev kaydedilemedi. Alanları kontrol edin.")
          : aiErrorText(result.error ?? "", t, "task"));
        return;
      }
      setGenerationId(null);
      setCriteria((current) => current.filter(({ text }) => text.trim()));
      setNotice(t("Taak opgeslagen.", "Görev kaydedildi."));
      router.refresh();
    } catch {
      setError(t("De taak kon niet worden opgeslagen. Probeer het opnieuw.", "Görev kaydedilemedi. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="quiz-form" onSubmit={save} noValidate>
      {generationId ? (
        <p className="ai-quiz-draft-notice" role="note">
          {t("Dit is een AI-concept. Lees en verbeter het, en klik daarna op Taak opslaan.", "Bu bir yapay zekâ taslağıdır. Okuyup düzeltin, ardından Görevi kaydet'e tıklayın.")}
        </p>
      ) : null}
      <fieldset className="quiz-card" disabled={pending}>
        <div className="form-field">
          <label htmlFor="task-instructions">{t("Taakinstructies voor de leerling", "Öğrenci için görev talimatları")}</label>
          <textarea id="task-instructions" rows={12} maxLength={100_000} value={instructions}
            onChange={(event) => { changed(); setInstructions(event.currentTarget.value); }} />
        </div>
      </fieldset>
      <fieldset className="quiz-card" disabled={pending}>
        <legend>{t("Beoordelingscriteria voor de leraar", "Öğretmen için değerlendirme ölçütleri")}</legend>
        <p className="form-hint">{t("Leerlingen zien deze criteria niet. Je ziet ze terug bij het beoordelen van inzendingen.", "Öğrenciler bu ölçütleri görmez. Gönderimleri değerlendirirken bunları görürsünüz.")}</p>
        {criteria.map((criterion, index) => (
          <div className="quiz-option" key={criterion.key}>
            <div className="form-field">
              <label htmlFor={`task-criterion-${criterion.key}`}>{t(`Criterium ${index + 1}`, `Ölçüt ${index + 1}`)}</label>
              <input id={`task-criterion-${criterion.key}`} maxLength={TASK_CRITERION_MAX_CHARACTERS} value={criterion.text}
                onChange={(event) => {
                  changed();
                  const text = event.currentTarget.value;
                  setCriteria((current) => current.map((item) => item.key === criterion.key ? { ...item, text } : item));
                }} />
            </div>
            <button type="button" className="secondary-action" onClick={() => {
              changed();
              setCriteria((current) => current.filter((item) => item.key !== criterion.key));
            }}>{t("Verwijderen", "Kaldır")}</button>
          </div>
        ))}
        <div className="quiz-actions">
          <button type="button" className="secondary-action ui-action-with-icon" disabled={criteria.length >= TASK_MAX_CRITERIA} onClick={() => {
            changed();
            setCriteria((current) => [...current, { key: nextKey.current++, text: "" }]);
          }}><UiIcon name="plus" />{t("Criterium toevoegen", "Ölçüt ekle")}</button>
        </div>
      </fieldset>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <p className="quiz-notice" role="status">{notice}</p>
      <div className="quiz-actions">
        <button type="submit" className="primary-action" disabled={pending}>
          {pending ? t("Bezig…", "Kaydediliyor…") : t("Taak opslaan", "Görevi kaydet")}
        </button>
      </div>
    </form>
  );
}

export function AiTaskAuthoring({ address, task, panel, initialDraft = null }: {
  address: TaskAuthoringAddress;
  task: TaskDraft;
  panel: AiQuizPanelProps;
  /** v1.6.1: a proposal opened from the AI-werkplek. */
  initialDraft?: AiTaskDraft | null;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [draft, setDraft] = useState<Draft | null>(initialDraft);

  return (
    <>
      <details className="ai-quiz-panel" open={panel.available && !task.instructions.trim() && !initialDraft ? true : undefined}>
        <summary>{t("Taak maken met AI", "Yapay zekâ ile görev oluştur")}</summary>
        <AiTaskPanel panel={panel} address={address} onDraft={setDraft} interfaceLanguage={language} />
      </details>
      <TaskEditor
        key={draft?.generationId ?? "saved"}
        address={address}
        initial={draft ?? task}
        aiGenerationId={draft?.generationId ?? null}
      />
    </>
  );
}
