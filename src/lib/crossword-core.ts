/** LMS-135: crossword words and the grid built from them. The grid is computed here, never by the AI. */

export const MIN_CROSSWORD_WORDS = 3;
export const MAX_CROSSWORD_WORDS = 30;
export const MIN_CROSSWORD_WORD_LENGTH = 2;
export const MAX_CROSSWORD_WORD_LENGTH = 20;

const wordPattern = /^\p{L}+$/u;

/** A word as the teacher typed it: letters only, 2 to 20 of them. */
export function parseCrosswordWord(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const word = value.trim().normalize("NFC");
  const length = [...word].length;
  return wordPattern.test(word) && length >= MIN_CROSSWORD_WORD_LENGTH && length <= MAX_CROSSWORD_WORD_LENGTH ? word : null;
}

/** Letters as they appear in the grid: upper case, with Turkish dotted and dotless i folded into I so both languages compare fairly. */
export function crosswordLetters(value: string): string[] {
  return [...value.normalize("NFC").toLocaleUpperCase("tr").replace(/[İIıi]/g, "I").normalize("NFC")].filter((letter) => /\p{L}/u.test(letter));
}

export function sameCrosswordWord(answer: string, word: string) {
  const given = crosswordLetters(answer);
  const expected = crosswordLetters(word);
  return given.length === expected.length && given.every((letter, index) => letter === expected[index]);
}

export type CrosswordDirection = "across" | "down";
/** One word in the grid; index points at the question it answers. */
export type CrosswordEntry = { index: number; number: number; row: number; col: number; direction: CrosswordDirection; length: number };
export type CrosswordLayout = { width: number; height: number; entries: CrosswordEntry[] };

type Placement = { index: number; row: number; col: number; direction: CrosswordDirection; letters: string[] };

const key = (row: number, col: number) => `${row},${col}`;
const step = (direction: CrosswordDirection) => direction === "across" ? [0, 1] as const : [1, 0] as const;

/** Deterministic: the same words always give the same grid. Words that cross nothing are placed apart below the grid. */
export function layoutCrossword(words: string[]): CrosswordLayout {
  const cells = new Map<string, { letter: string; across: boolean; down: boolean }>();
  const placed: Placement[] = [];
  const order = words.map((word, index) => ({ index, letters: crosswordLetters(word) }))
    .sort((a, b) => b.letters.length - a.letters.length || a.index - b.index);
  const bounds = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };

  function fits(letters: string[], row: number, col: number, direction: CrosswordDirection) {
    const [dr, dc] = step(direction);
    const before = cells.get(key(row - dr, col - dc));
    const after = cells.get(key(row + dr * letters.length, col + dc * letters.length));
    if (before || after) return -1;
    let crossings = 0;
    for (const [offset, letter] of letters.entries()) {
      const r = row + dr * offset;
      const c = col + dc * offset;
      const cell = cells.get(key(r, c));
      if (cell) {
        if (cell.letter !== letter || cell[direction]) return -1;
        crossings += 1;
      } else {
        // A new letter may not touch another word side by side.
        const side1 = cells.get(key(r + dc, c + dr));
        const side2 = cells.get(key(r - dc, c - dr));
        if (side1 || side2) return -1;
      }
    }
    return crossings === letters.length ? -1 : crossings;
  }

  function place(index: number, letters: string[], row: number, col: number, direction: CrosswordDirection) {
    const [dr, dc] = step(direction);
    for (const [offset, letter] of letters.entries()) {
      const r = row + dr * offset;
      const c = col + dc * offset;
      const cell = cells.get(key(r, c)) ?? { letter, across: false, down: false };
      cell[direction] = true;
      cells.set(key(r, c), cell);
      bounds.minRow = Math.min(bounds.minRow, r);
      bounds.maxRow = Math.max(bounds.maxRow, r);
      bounds.minCol = Math.min(bounds.minCol, c);
      bounds.maxCol = Math.max(bounds.maxCol, c);
    }
    placed.push({ index, row, col, direction, letters });
  }

  for (const [position, { index, letters }] of order.entries()) {
    if (position === 0) {
      place(index, letters, 0, 0, "across");
      continue;
    }
    let best: { row: number; col: number; direction: CrosswordDirection; score: number } | null = null;
    for (const other of placed) {
      const direction: CrosswordDirection = other.direction === "across" ? "down" : "across";
      const [odr, odc] = step(other.direction);
      const [dr, dc] = step(direction);
      for (const [otherOffset, otherLetter] of other.letters.entries()) {
        for (const [offset, letter] of letters.entries()) {
          if (letter !== otherLetter) continue;
          const row = other.row + odr * otherOffset - dr * offset;
          const col = other.col + odc * otherOffset - dc * offset;
          const crossings = fits(letters, row, col, direction);
          if (crossings < 1) continue;
          const width = Math.max(bounds.maxCol, col + dc * (letters.length - 1)) - Math.min(bounds.minCol, col) + 1;
          const height = Math.max(bounds.maxRow, row + dr * (letters.length - 1)) - Math.min(bounds.minRow, row) + 1;
          // More crossings first, then a compact, squarish grid.
          const score = crossings * 1000 - width * height - Math.abs(width - height);
          if (!best || score > best.score) best = { row, col, direction, score };
        }
      }
    }
    if (best) place(index, letters, best.row, best.col, best.direction);
    else place(index, letters, bounds.maxRow + 2, bounds.minCol, "across");
  }

  const starts = [...new Set(placed.map(({ row, col }) => key(row - bounds.minRow, col - bounds.minCol)))]
    .map((value) => value.split(",").map(Number) as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const numbers = new Map(starts.map(([row, col], index) => [key(row, col), index + 1]));
  const entries = placed.map(({ index, row, col, direction, letters }) => {
    const r = row - bounds.minRow;
    const c = col - bounds.minCol;
    return { index, number: numbers.get(key(r, c))!, row: r, col: c, direction, length: letters.length };
  }).sort((a, b) => a.number - b.number || (a.direction === "across" ? -1 : 1));
  return { width: bounds.maxCol - bounds.minCol + 1, height: bounds.maxRow - bounds.minRow + 1, entries };
}
