import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LessonRichTextView } from "../src/components/lesson-rich-text-view.ts";
import { parseLessonContent } from "../src/lib/lesson-core.ts";
import { parseLessonRichText, plainToRichText, richTextImageIds, richTextToPlain } from "../src/lib/lesson-rich-text.ts";

const imageId = "85078894-cd4b-49d6-adc5-474fdbccd68d";
const doc = (...content: unknown[]) => ({ type: "doc", content });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string, ...marks: unknown[]) => ({ type: "text", text: value, marks });

test("formatting is rebuilt from a fixed list and rendered without raw HTML", () => {
  const parsed = parseLessonRichText(doc(
    { type: "heading", attrs: { level: 2, align: "center", dir: "x", onclick: "x" }, content: [text("Fatiha")] },
    paragraph(text("<script>", { type: "bold" }), text(" les", { type: "link", attrs: { href: "https://a.nl", target: "x" } }), text("!", { type: "textColor", attrs: { color: "danger" } })),
    { type: "orderedList", attrs: { start: 3 }, content: [{ type: "listItem", content: [paragraph(text("een"))] }, { type: "listItem", content: [paragraph(text("twee"))] }] },
    { type: "blockquote", content: [{ type: "image", attrs: { imageId, alt: "Een zee", width: "half" } }] },
  ));
  assert.ok(parsed);
  assert.equal(richTextToPlain(parsed), "Fatiha\n\n<script> les!\n\n3. een\n4. twee\n\n🖼 Een zee");
  assert.deepEqual(richTextImageIds(parsed), [imageId]);
  assert.doesNotMatch(JSON.stringify(parsed), /onclick|target|dir/);
  const html = renderToStaticMarkup(LessonRichTextView({ doc: parsed, courseId: "c", lessonId: "l", headingShift: 3 }));
  assert.match(html, /<h5 dir="auto" data-align="center" data-level="2">Fatiha<\/h5>/);
  assert.match(html, /<strong>&lt;script&gt;<\/strong><a href="https:\/\/a.nl\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, new RegExp(`<img src="/api/courses/c/lesson-images/l/${imageId}" alt="Een zee" data-width="half"`));
});

test("anything outside the list is refused", () => {
  let deep: unknown = paragraph(text("x"));
  for (let level = 0; level < 20; level += 1) deep = { type: "blockquote", content: [deep] };
  for (const value of [
    null, "tekst", { type: "doc" }, doc(), doc({ type: "script" }), doc(text("los")), doc(paragraph({ type: "image", attrs: { imageId, alt: "", width: "full" } })),
    doc(paragraph(text("x", { type: "link", attrs: { href: "javascript:alert(1)" } }))), doc(paragraph(text("x", { type: "link", attrs: { href: "http://a.nl" } }))),
    doc(paragraph(text("x", { type: "textColor", attrs: { color: "red;position:fixed" } }))), doc(paragraph(text("a\u0000b"))), doc(paragraph(text("x".repeat(100_001)))),
    doc({ type: "heading", attrs: { level: 1 }, content: [text("x")] }), doc({ type: "bulletList", content: [paragraph(text("x"))] }),
    doc({ type: "image", attrs: { imageId: "https://evil.example/x.png", alt: "", width: "full" } }), doc({ type: "image", attrs: { imageId, alt: "x".repeat(241), width: "full" } }),
    doc(deep),
  ]) assert.equal(parseLessonRichText(value), null, JSON.stringify(value)?.slice(0, 120));
});

test("only a text lesson takes formatting; plain text clears it", () => {
  const richText = doc(paragraph(text("Hallo")));
  assert.equal(parseLessonContent("TEXT", { richText })?.textContent, "Hallo");
  assert.deepEqual(parseLessonContent("TEXT", { text: "Hallo" }), { textContent: "Hallo", richContent: null, contentUrl: null });
  assert.deepEqual(parseLessonContent("TEXT", { richText: doc({ type: "paragraph" }) }), { textContent: null, richContent: null, contentUrl: null });
  assert.equal(parseLessonContent("TASK", { richText }), null);
  assert.equal(parseLessonContent("TEXT", { richText, text: "Hallo" }), null);
});

test("an existing plain lesson opens with its paragraphs and lines", () => {
  const opened = plainToRichText("Regel 1\nRegel 2\n\n\nNieuw");
  assert.ok(parseLessonRichText(opened));
  assert.equal(richTextToPlain(opened), "Regel 1\nRegel 2\n\nNieuw");
  assert.ok(parseLessonRichText(plainToRichText("")));
});
