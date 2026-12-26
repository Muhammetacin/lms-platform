import { createElement as h, Fragment, type ReactNode } from "react";
import { lessonImagePath, type RichDoc, type RichMark, type RichNode } from "../lib/lesson-rich-text.ts";

function marked(text: ReactNode, marks: RichMark[] = []): ReactNode {
  return marks.reduceRight<ReactNode>((child, mark) => {
    switch (mark.type) {
      case "bold": return h("strong", null, child);
      case "italic": return h("em", null, child);
      case "textColor": return h("span", { "data-color": mark.attrs.color }, child);
      case "link": return h("a", { href: mark.attrs.href, target: "_blank", rel: "noopener noreferrer", referrerPolicy: "no-referrer" }, child);
    }
  }, text);
}

/** De opgemaakte lestekst als React-elementen, nooit als HTML. `headingShift` houdt de koppen onder de kop van de pagina. */
export function LessonRichTextView({ doc, courseId, lessonId, headingShift = 0 }: { doc: RichDoc; courseId: string; lessonId: string; headingShift?: number }) {
  const list = (nodes: RichNode[] = []) => nodes.map((node, index) => h(Fragment, { key: index }, render(node)));
  // dir="auto": een alinea in het Arabisch loopt vanzelf van rechts naar links.
  const block = (align: "center" | null) => ({ dir: "auto", "data-align": align ?? undefined });
  function render(node: RichNode): ReactNode {
    switch (node.type) {
      case "text": return marked(node.text, node.marks);
      case "hardBreak": return h("br");
      case "paragraph": return h("p", block(node.attrs.align), list(node.content));
      case "heading": return h(`h${node.attrs.level + headingShift}`, { ...block(node.attrs.align), "data-level": node.attrs.level }, list(node.content));
      case "bulletList": return h("ul", null, list(node.content));
      case "orderedList": return h("ol", { start: node.attrs.start }, list(node.content));
      case "listItem": return h("li", { dir: "auto" }, list(node.content));
      case "blockquote": return h("blockquote", null, list(node.content));
      case "image": return h("img", {
        src: lessonImagePath(courseId, lessonId, node.attrs.imageId), alt: node.attrs.alt, "data-width": node.attrs.width, loading: "lazy",
      });
    }
  }
  return h("div", { className: "lesson-rich-text" }, list(doc.content));
}
