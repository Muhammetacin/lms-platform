"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";

/** Bestandskiezer in de huisstijl: eigen knop en bestandsnaam in NL/TR in plaats van de browserknop ("Choose File"). */
export const FilePicker = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(function FilePicker(
  { className, onChange, ...props },
  ref,
) {
  const t = interfaceText(useInterfaceLanguage());
  const [name, setName] = useState("");
  return (
    <div className="file-picker">
      <input
        {...props}
        ref={ref}
        type="file"
        className={["file-picker-input", className].filter(Boolean).join(" ")}
        onChange={(event) => {
          setName(event.currentTarget.files?.[0]?.name ?? "");
          onChange?.(event);
        }}
      />
      <span className="file-picker-button secondary-action" aria-hidden="true">{t("Bestand kiezen", "Dosya seç")}</span>
      <span className="file-picker-name" aria-hidden="true">{name || t("Nog geen bestand gekozen", "Henüz dosya seçilmedi")}</span>
    </div>
  );
});
