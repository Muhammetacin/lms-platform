"use client";

import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";

/** Nieuw wachtwoord en bevestiging, voor account activeren en wachtwoord herstellen. */
export function NewPasswordFields({ idPrefix, label, password, confirmPassword, onPassword, onConfirmPassword }: {
  idPrefix: string;
  label: string;
  password: string;
  confirmPassword: string;
  onPassword(value: string): void;
  onConfirmPassword(value: string): void;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const [visible, setVisible] = useState(false);
  // Pas een fout tonen als iemand het veld verlaat, niet al na de eerste letter.
  const [passwordLeft, setPasswordLeft] = useState(false);
  const [confirmLeft, setConfirmLeft] = useState(false);
  const type = visible ? "text" : "password";
  const id = `${idPrefix}-password`;
  const confirmId = `${idPrefix}-confirm-password`;

  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="k-auth-password">
        <input id={id} name="password" type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false}
          minLength={12} maxLength={1024} required aria-describedby={`${idPrefix}-hint`} value={password}
          onChange={(event) => onPassword(event.target.value)} onBlur={() => setPasswordLeft(true)} />
        <button type="button" className="k-auth-reveal" aria-pressed={visible} aria-controls={`${id} ${confirmId}`}
          aria-label={t("Toon wat je typt", "Yazdığını göster")} title={t("Toon wat je typt", "Yazdığını göster")}
          onClick={() => setVisible(!visible)}><UiIcon name="view" /></button>
      </div>
      <p id={`${idPrefix}-hint`} className="activation-hint">{t("Gebruik minstens 12 tekens. Je wachtwoord wordt veilig opgeslagen.", "En az 12 karakter kullanın. Parolanız güvenli biçimde saklanır.")}</p>
      {passwordLeft && password.length > 0 && [...password].length < 12 && (
        <p className="activation-error" role="alert">{t("Gebruik minstens 12 tekens.", "En az 12 karakter kullanın.")}</p>
      )}
      <label htmlFor={confirmId}>{t("Bevestig je wachtwoord", "Parolanızı doğrulayın")}</label>
      <input id={confirmId} name="confirmPassword" type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false}
        minLength={12} maxLength={1024} required value={confirmPassword}
        onChange={(event) => onConfirmPassword(event.target.value)} onBlur={() => setConfirmLeft(true)} />
      {confirmLeft && confirmPassword.length > 0 && password !== confirmPassword && (
        <p className="activation-error" role="alert">{t("De wachtwoorden komen niet overeen.", "Parolalar eşleşmiyor.")}</p>
      )}
    </>
  );
}
