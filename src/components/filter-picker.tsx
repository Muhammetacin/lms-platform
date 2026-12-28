"use client";

import { useRef, useState } from "react";
import { useInterfaceLanguage } from "./interface-language-context";
import { useCloseOutside } from "./use-close-outside";
import { useMenuOnTop } from "./use-menu-on-top";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";

export function FilterPicker<Value extends string>({ label, allLabel, options, selected, onChange }: {
  label: string;
  allLabel: string;
  options: ReadonlyArray<{ value: Value; label: string }>;
  selected: Value[];
  onChange(next: Value[]): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useCloseOutside(picker);
  useMenuOnTop(picker, "start");
  const normalize = (text: string) => text.toLocaleLowerCase(interfaceLocale(language)).normalize("NFD").replace(/\p{M}/gu, "");
  const visible = options.filter((option) => normalize(option.label).includes(normalize(query.trim())));
  const selectedLabel = selected.length === 0 ? allLabel : options.filter(({ value }) => selected.includes(value)).map((option) => option.label).join(", ");

  return (
    <details className="filter-picker form-field" ref={picker}
      onToggle={(event) => {
        if (event.currentTarget.open) search.current?.focus();
        else setQuery("");
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          summary.current?.focus();
        }
      }}>
      <summary ref={summary}>
        <span className="filter-picker-label">{label}</span>
        <span className="filter-picker-value">{selectedLabel}<span className="picker-chevron" aria-hidden="true" /></span>
      </summary>
      <div className="filter-picker-options" popover="manual" role="group" aria-label={label}>
        <input ref={search} type="search" aria-label={t("Zoek opties", "Seçenekleri ara")}
          placeholder={t("Zoek opties", "Seçenekleri ara")} value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        {visible.length ? visible.map((option) => (
          <label key={option.value}>
            <input type="checkbox" checked={selected.includes(option.value)} onChange={(event) =>
              onChange(event.currentTarget.checked ? [...selected, option.value] : selected.filter((item) => item !== option.value))} />
            {option.label}
          </label>
        )) : <p>{t("Geen opties gevonden.", "Seçenek bulunamadı.")}</p>}
        {selected.length > 0 && <button className="secondary-action" type="button" onClick={() => onChange([])}>{t("Selectie wissen", "Seçimi temizle")}</button>}
      </div>
    </details>
  );
}
