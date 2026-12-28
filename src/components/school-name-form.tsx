"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { saveOrganization } from "@/app/organizations/actions";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";

/** v1.2.13: de directeur wijzigt de schoolnaam op het dashboard (de scholenpagina is alleen voor de platformbeheerder). */
export function SchoolNameForm({ organizationId, name }: { organizationId: string; name: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setNotice(null);
    const form = new FormData();
    form.set("operation", "rename");
    form.set("organizationId", organizationId);
    form.set("name", value);
    try {
      const result = await saveOrganization(form);
      if (result === "unauthenticated") router.replace("/login");
      else if (result === "renamed") {
        setNotice({ ok: true, text: t("Schoolnaam opgeslagen.", "Okul adı kaydedildi.") });
        router.refresh();
      } else if (result === "invalid") {
        setNotice({ ok: false, text: t("Gebruik een naam van 2 tot 120 tekens.", "2 ile 120 karakter arasında bir ad kullanın.") });
      } else if (result === "forbidden") {
        setNotice({ ok: false, text: t("Je hebt geen toegang tot deze actie.", "Bu işlemi yapma yetkiniz yok.") });
      } else {
        setNotice({ ok: false, text: t("De wijziging kon niet worden opgeslagen. Probeer opnieuw.", "Değişiklik kaydedilemedi. Tekrar deneyin.") });
      }
    } catch {
      setNotice({ ok: false, text: t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin.") });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="school-name-settings" aria-labelledby="school-name-heading">
      <h2 id="school-name-heading">{t("Schoolgegevens", "Okul bilgileri")}</h2>
      <form className="course-form" onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="school-name">{t("Schoolnaam", "Okul adı")}</label>
          <input id="school-name" type="text" value={value} minLength={2} maxLength={120} required disabled={pending}
            onChange={(event) => { setValue(event.currentTarget.value); setNotice(null); }} />
        </div>
        {notice ? <p className={notice.ok ? undefined : "error-message"} role={notice.ok ? "status" : "alert"}>{notice.text}</p> : null}
        <div>
          <button type="submit" className="primary-action" disabled={pending || value.trim() === name}>
            {pending ? t("Opslaan…", "Kaydediliyor…") : t("Naam opslaan", "Adı kaydet")}
          </button>
        </div>
      </form>
    </section>
  );
}
