"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { CrosswordDirection, CrosswordEntry, CrosswordLayout } from "@/lib/crossword-core";
import type { interfaceText } from "@/lib/interface-language";

/** LMS-135: a playable crossword grid. Letters live in `cells`, keyed "row,col". */

export type CrosswordCells = Record<string, string>;

const cellKey = (row: number, col: number) => `${row},${col}`;

export function crosswordEntryCells(entry: CrosswordEntry) {
  return Array.from({ length: entry.length }, (_, offset) => entry.direction === "across"
    ? cellKey(entry.row, entry.col + offset)
    : cellKey(entry.row + offset, entry.col));
}

/** One answer per question, in question order; an empty square leaves the word short. */
export function crosswordAnswers(layout: CrosswordLayout, questionCount: number, cells: CrosswordCells) {
  const answers = Array.from({ length: questionCount }, () => "");
  for (const entry of layout.entries) answers[entry.index] = crosswordEntryCells(entry).map((key) => cells[key] ?? "").join("");
  return answers;
}

export function CrosswordGrid({ layout, clues, cells, onChange, disabled, t }: {
  layout: CrosswordLayout;
  clues: string[];
  cells: CrosswordCells;
  onChange(cells: CrosswordCells): void;
  disabled: boolean;
  t: ReturnType<typeof interfaceText>;
}) {
  const [direction, setDirection] = useState<CrosswordDirection>("across");
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const open = new Set(layout.entries.flatMap(crosswordEntryCells));
  const numbers = new Map(layout.entries.map((entry) => [cellKey(entry.row, entry.col), entry.number]));

  function focus(row: number, col: number) {
    inputs.current.get(cellKey(row, col))?.focus();
  }

  function move(row: number, col: number, steps: number, along = direction) {
    const [dr, dc] = along === "across" ? [0, steps] : [steps, 0];
    if (open.has(cellKey(row + dr, col + dc))) focus(row + dr, col + dc);
  }

  function setLetter(row: number, col: number, value: string) {
    const letter = [...value.normalize("NFC").toLocaleUpperCase("tr")].filter((char) => /\p{L}/u.test(char)).at(-1) ?? "";
    onChange({ ...cells, [cellKey(row, col)]: letter });
    if (letter) move(row, col, 1);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>, row: number, col: number) {
    const arrows: Record<string, [CrosswordDirection, number]> = {
      ArrowRight: ["across", 1], ArrowLeft: ["across", -1], ArrowDown: ["down", 1], ArrowUp: ["down", -1],
    };
    const arrow = arrows[event.key];
    if (arrow) {
      event.preventDefault();
      setDirection(arrow[0]);
      move(row, col, arrow[1], arrow[0]);
    } else if (event.key === "Backspace" && !cells[cellKey(row, col)]) {
      event.preventDefault();
      move(row, col, -1);
    }
  }

  function clueList(along: CrosswordDirection) {
    return layout.entries.filter((entry) => entry.direction === along).map((entry) => (
      <li key={`${entry.number}-${along}`}>
        <button type="button" className="crossword-clue" disabled={disabled} onClick={() => {
          setDirection(along);
          focus(entry.row, entry.col);
        }}>
          <strong>{entry.number}.</strong> {clues[entry.index]} ({entry.length})
        </button>
      </li>
    ));
  }

  return (
    <div className="crossword">
      <div className="crossword-scroll">
        <div className="crossword-grid" role="group" aria-label={t("Kruiswoordraadsel", "Bulmaca")}
          style={{ gridTemplateColumns: `repeat(${layout.width}, var(--crossword-cell))` }}>
          {Array.from({ length: layout.height }, (_, row) => Array.from({ length: layout.width }, (_, col) => {
            const key = cellKey(row, col);
            if (!open.has(key)) return <span key={key} className="crossword-block" aria-hidden="true" />;
            const number = numbers.get(key);
            return (
              <label key={key} className="crossword-cell">
                {number ? <span className="crossword-number" aria-hidden="true">{number}</span> : null}
                <input ref={(element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
                  value={cells[key] ?? ""} disabled={disabled} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                  aria-label={t(`Rij ${row + 1}, kolom ${col + 1}`, `Satır ${row + 1}, sütun ${col + 1}`)}
                  onChange={(event) => setLetter(row, col, event.currentTarget.value)}
                  onKeyDown={(event) => keyDown(event, row, col)} />
              </label>
            );
          }))}
        </div>
      </div>
      <div className="crossword-clues">
        <section>
          <h2>{t("Horizontaal", "Soldan sağa")}</h2>
          <ol>{clueList("across")}</ol>
        </section>
        <section>
          <h2>{t("Verticaal", "Yukarıdan aşağıya")}</h2>
          <ol>{clueList("down")}</ol>
        </section>
      </div>
    </div>
  );
}
