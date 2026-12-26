import { parseLessonTextContent, parseLessonUrl } from "./lesson-core.ts";

/**
 * Opgemaakte tekstles: het JSON-formaat van de editor (Tiptap), met een vaste lijst van toegestane onderdelen.
 * De server bouwt elk onderdeel opnieuw op, dus er komt nooit HTML of een onbekend veld in de database.
 */
export const lessonTextColors = ["primary", "accent", "danger"] as const;
export type LessonTextColor = (typeof lessonTextColors)[number];
export const lessonImageWidths = ["small", "half", "full"] as const;
export type LessonImageWidth = (typeof lessonImageWidths)[number];
export const lessonImageRules = { limitMB: 2, maxPerLesson: 30, altMax: 240 };

export type RichMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "link"; attrs: { href: string } }
  | { type: "textColor"; attrs: { color: LessonTextColor } };
type Align = { align: "center" | null };
export type RichNode =
  | { type: "text"; text: string; marks?: RichMark[] }
  | { type: "hardBreak" }
  | { type: "paragraph"; attrs: Align; content?: RichNode[] }
  | { type: "heading"; attrs: Align & { level: 2 | 3 }; content?: RichNode[] }
  | { type: "bulletList" | "listItem" | "blockquote"; content: RichNode[] }
  | { type: "orderedList"; attrs: { start: number }; content: RichNode[] }
  | { type: "image"; attrs: { imageId: string; alt: string; width: LessonImageWidth } };
export type RichDoc = { type: "doc"; content: RichNode[] };

const MAX_DEPTH = 12;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const inline = ["text", "hardBreak"];
const blocks = ["paragraph", "heading", "bulletList", "orderedList", "blockquote", "image"];
const lists = ["paragraph", "bulletList", "orderedList", "image"];

class InvalidRichText extends Error {}
const invalid = (): never => { throw new InvalidRichText(); };
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : invalid();
const oneOf = <T extends string>(options: readonly T[], value: unknown): T =>
  options.find((option) => option === value) ?? invalid();
const align = (attrs: Record<string, unknown>) => ({ align: attrs.align === "center" ? "center" as const : null });

function parseMark(value: unknown): RichMark {
  const mark = record(value);
  if (mark.type === "bold" || mark.type === "italic") return { type: mark.type };
  if (mark.type === "textColor") return { type: "textColor", attrs: { color: oneOf(lessonTextColors, record(mark.attrs).color) } };
  if (mark.type !== "link") return invalid();
  const url = parseLessonUrl(record(mark.attrs).href);
  return url.valid && url.value ? { type: "link", attrs: { href: url.value } } : invalid();
}

function parseChildren(value: unknown, allowed: readonly string[], depth: number, required: boolean): RichNode[] {
  if (depth > MAX_DEPTH) return invalid();
  const children = value === undefined ? [] : Array.isArray(value) ? value : invalid();
  if (required && children.length === 0) return invalid();
  return children.map((child: unknown) => parseNode(child, allowed, depth));
}

function parseNode(value: unknown, allowed: readonly string[], depth: number): RichNode {
  const node = record(value);
  const attrs = node.attrs === undefined ? {} : record(node.attrs);
  const type = oneOf(allowed, node.type);
  const children = (types: readonly string[], required = true) => parseChildren(node.content, types, depth + 1, required);
  switch (type) {
    case "text": {
      if (typeof node.text !== "string" || !node.text || !parseLessonTextContent(node.text).valid) return invalid();
      const marks = node.marks === undefined ? [] : Array.isArray(node.marks) && node.marks.length <= 4 ? node.marks.map(parseMark) : invalid();
      return { type, text: node.text, ...(marks.length ? { marks } : {}) };
    }
    case "hardBreak": return { type };
    case "paragraph": return { type, attrs: align(attrs), content: children(inline, false) };
    case "heading": return { type, attrs: { ...align(attrs), level: attrs.level === 2 || attrs.level === 3 ? attrs.level : invalid() }, content: children(inline, false) };
    case "bulletList": return { type, content: children(["listItem"]) };
    case "orderedList": {
      const start = attrs.start ?? 1;
      if (!Number.isSafeInteger(start) || (start as number) < 0 || (start as number) > 9999) return invalid();
      return { type, attrs: { start: start as number }, content: children(["listItem"]) };
    }
    case "listItem": return { type, content: children(lists) };
    case "blockquote": return { type, content: children(blocks) };
    case "image": {
      const { imageId, alt } = attrs;
      if (typeof imageId !== "string" || !uuid.test(imageId)) return invalid();
      if (typeof alt !== "string" || alt.length > lessonImageRules.altMax || /[\p{Cc}\p{Cs}]/u.test(alt)) return invalid();
      return { type, attrs: { imageId, alt: alt.trim(), width: oneOf(lessonImageWidths, attrs.width) } };
    }
    default: return invalid();
  }
}

/** Geeft het nagekeken document terug, of null als er iets in staat dat niet mag. */
export function parseLessonRichText(value: unknown): RichDoc | null {
  try {
    const doc = record(value);
    if (doc.type !== "doc") return null;
    const parsed: RichDoc = { type: "doc", content: parseChildren(doc.content, blocks, 1, true) };
    return parseLessonTextContent(richTextToPlain(parsed)).valid ? parsed : null;
  } catch (error) {
    if (error instanceof InvalidRichText) return null;
    throw error;
  }
}

function plain(node: RichNode): string {
  switch (node.type) {
    case "text": return node.text;
    case "hardBreak": return "\n";
    case "image": return `🖼 ${node.attrs.alt}`.trim();
    case "paragraph":
    case "heading": return (node.content ?? []).map(plain).join("");
    case "bulletList": return node.content.map((item) => `• ${plain(item)}`).join("\n");
    case "orderedList": return node.content.map((item, index) => `${node.attrs.start + index}. ${plain(item)}`).join("\n");
    case "listItem": return node.content.map(plain).join("\n");
    case "blockquote": return node.content.map(plain).join("\n\n");
  }
}

/** De platte tekst die de AI, de export en de controle bij publiceren lezen. */
export function richTextToPlain(doc: RichDoc): string {
  return doc.content.map(plain).join("\n\n");
}

export function richTextImageIds(doc: RichDoc): string[] {
  const ids = new Set<string>();
  const visit = (node: RichNode) => {
    if (node.type === "image") ids.add(node.attrs.imageId);
    else if ("content" in node) node.content?.forEach(visit);
  };
  doc.content.forEach(visit);
  return [...ids];
}

/** Een oude les zonder opmaak openen in de editor: lege regel = nieuwe alinea, enkele regel = nieuwe regel. */
export function plainToRichText(text: string): RichDoc {
  const paragraphs = text.trim() ? text.replace(/\r\n?/g, "\n").split(/\n{2,}/) : [""];
  return {
    type: "doc",
    content: paragraphs.map((paragraph) => ({
      type: "paragraph",
      attrs: { align: null },
      content: paragraph.split("\n").flatMap((line, index): RichNode[] => [
        ...(index ? [{ type: "hardBreak" as const }] : []),
        ...(line ? [{ type: "text" as const, text: line }] : []),
      ]),
    })),
  };
}

export function lessonImagePath(courseId: string, lessonId: string, imageId?: string) {
  return `/api/courses/${courseId}/lesson-images/${lessonId}${imageId ? `/${imageId}` : ""}`;
}
