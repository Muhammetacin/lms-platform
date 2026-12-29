"use client";

import { createElement as h, Fragment, useEffect, useId, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";

type SelectOption<Value> = {
  value: Value;
  label: string;
  /** Kopje boven de optie; opties met hetzelfde kopje staan achter elkaar. */
  group?: string;
};

function calculatePopupStyle(rect: DOMRect, rowCount: number): CSSProperties {
  const viewportPadding = 8;
  const width = Math.min(Math.max(rect.width, 180), window.innerWidth - viewportPadding * 2);
  const desiredHeight = Math.min(rowCount * 44 + 12, window.innerHeight - viewportPadding * 2);
  const spaceBelow = window.innerHeight - rect.bottom - viewportPadding * 2;
  const spaceAbove = rect.top - viewportPadding * 2;
  const opensAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
  const height = Math.max(0, Math.min(desiredHeight, opensAbove ? spaceAbove : spaceBelow));
  const top = opensAbove
    ? rect.top - height - viewportPadding
    : rect.bottom + viewportPadding;
  const left = Math.min(Math.max(rect.left, viewportPadding), window.innerWidth - width - viewportPadding);

  return { top, left, width, maxHeight: height };
}

/** Zonder hoofdletters en accenten, zodat "o" ook "Ödev" vindt. */
function searchable(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** De keuzelijst van Kademe, in plaats van `<select>`. Met `name` gaat de keuze mee in een formulier. */
export function CourseBuilderSelect<Value extends string>({
  id: givenId,
  labelId,
  label,
  name,
  value: givenValue,
  defaultValue,
  options,
  disabled = false,
  describedBy,
  invalid = false,
  onValueChange,
}: {
  id?: string;
  /** De naam komt uit `labelId`, uit `label`, of uit een `<label htmlFor>` buiten de lijst. */
  labelId?: string;
  label?: string;
  name?: string;
  value?: Value;
  /** Voor een formulier dat zelf geen keuze bijhoudt. */
  defaultValue?: Value;
  options: SelectOption<NoInfer<Value>>[];
  disabled?: boolean;
  /** Id van de foutmelding onder het veld. */
  describedBy?: string;
  invalid?: boolean;
  onValueChange?(value: NoInfer<Value>): void;
}) {
  const uniqueId = useId();
  const id = givenId ?? uniqueId;
  const [ownValue, setOwnValue] = useState(defaultValue);
  const value = givenValue ?? ownValue ?? options[0].value;
  const [typed, setTyped] = useState({ text: "", at: 0 });
  const listboxId = `${uniqueId}-options`;
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState(value);
  const [popupStyle, setPopupStyle] = useState<CSSProperties>();
  const groups = [...new Set(options.map(({ group }) => group))];
  const rowCount = options.length + groups.filter(Boolean).length;
  const selectedOption = options.find((option) => option.value === value) ?? options[0];

  function positionPopup() {
    const trigger = document.getElementById(id);
    if (trigger instanceof HTMLButtonElement) setPopupStyle(calculatePopupStyle(trigger.getBoundingClientRect(), rowCount));
  }

  function openListbox() {
    if (disabled) return;
    setActiveValue(value);
    positionPopup();
    setOpen(true);
  }

  function closeListbox() {
    setOpen(false);
    setActiveValue(value);
  }

  function selectOption(nextValue: Value) {
    setOwnValue(nextValue);
    onValueChange?.(nextValue);
    setOpen(false);
    document.getElementById(id)?.focus();
  }

  function moveActiveOption(direction: 1 | -1) {
    setActiveValue((currentValue) => {
      const currentIndex = options.findIndex((option) => option.value === currentValue);
      const nextIndex = (currentIndex + direction + options.length) % options.length;
      return options[nextIndex]?.value ?? value;
    });
  }

  function onTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Tab" && open) {
      closeListbox();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openListbox();
      } else {
        moveActiveOption(event.key === "ArrowDown" ? 1 : -1);
      }
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      if (!open) return;
      event.preventDefault();
      const option = event.key === "Home" ? options[0] : options.at(-1);
      if (option) setActiveValue(option.value);
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setActiveValue(value);
      return;
    }

    // Typen springt naar de eerste optie die zo begint, zoals in een gewone keuzelijst.
    const typing = event.timeStamp - typed.at < 700;
    if (event.key.length === 1 && (event.key !== " " || typing) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const text = (typing ? typed.text : "") + searchable(event.key);
      setTyped({ text, at: event.timeStamp });
      const match = options.find((option) => searchable(option.label).startsWith(text));
      if (!open) openListbox();
      if (match) setActiveValue(match.value);
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        openListbox();
      } else {
        selectOption(activeValue);
      }
    }
  }

  useEffect(() => {
    if (!open) return;

    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const trigger = document.getElementById(id);
      const listbox = document.getElementById(listboxId);
      if (trigger?.contains(target) || listbox?.contains(target)) return;
      setOpen(false);
      setActiveValue(value);
    };
    const reposition = () => {
      const trigger = document.getElementById(id);
      if (trigger instanceof HTMLButtonElement) setPopupStyle(calculatePopupStyle(trigger.getBoundingClientRect(), rowCount));
    };

    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [id, listboxId, open, rowCount, value]);

  useEffect(() => {
    if (!open) return;
    const listbox = document.getElementById(listboxId);
    const option = document.getElementById(`${listboxId}-${activeValue}`);
    if (!listbox || !option) return;
    const popup = listbox.getBoundingClientRect();
    const item = option.getBoundingClientRect();
    if (item.top < popup.top) listbox.scrollTop += item.top - popup.top;
    else if (item.bottom > popup.bottom) listbox.scrollTop += item.bottom - popup.bottom;
  }, [activeValue, listboxId, open]);

  const activeDescendant = options.find((option) => option.value === activeValue);
  const renderOption = (option: SelectOption<Value>) => h("div", {
    key: option.value,
    id: `${listboxId}-${option.value}`,
    className: "lesson-type-option",
    role: "option",
    "aria-selected": option.value === value,
    "data-active": option.value === activeValue ? "true" : undefined,
    onMouseEnter: () => setActiveValue(option.value),
    onClick: () => selectOption(option.value),
  },
    h("span", null, option.label),
    option.value === value ? h("span", { className: "lesson-type-check", "aria-hidden": "true" }, "✓") : null,
  );
  const popup = open && typeof document !== "undefined" && popupStyle
    ? createPortal(
        h("div", {
          id: listboxId,
          className: "lesson-type-listbox",
          role: "listbox",
          "aria-label": label,
          "aria-labelledby": label ? undefined : labelId ?? id,
          style: popupStyle,
        }, groups.map((group) => {
          const items = options.filter((option) => option.group === group).map(renderOption);
          return group
            ? h("div", { key: group, role: "group", "aria-label": group },
                h("div", { className: "lesson-type-group", "aria-hidden": "true" }, group), items)
            : items;
        })),
        document.getElementById(id)?.closest("dialog") ?? document.body,
      )
    : null;

  return h(Fragment, null,
    h("button", {
      id,
      className: "lesson-type-trigger",
      type: "button",
      role: "combobox",
      "aria-label": label,
      "aria-labelledby": labelId,
      "aria-haspopup": "listbox",
      "aria-expanded": open,
      "aria-controls": open ? listboxId : undefined,
      "aria-activedescendant": open && activeDescendant ? `${listboxId}-${activeDescendant.value}` : undefined,
      "aria-describedby": describedBy,
      "aria-invalid": invalid || undefined,
      disabled,
      onClick: () => (open ? closeListbox() : openListbox()),
      onKeyDown: onTriggerKeyDown,
    },
      h("span", null, selectedOption?.label ?? value),
      h("span", { className: "lesson-type-indicator", "aria-hidden": "true" }),
    ),
    name ? h("input", { type: "hidden", name, value, disabled }) : null,
    popup,
  );
}
