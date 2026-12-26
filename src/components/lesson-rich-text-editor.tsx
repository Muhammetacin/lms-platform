"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Extension, Mark, mergeAttributes, Node, type Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { FilePicker } from "@/components/file-picker";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";
import { validateLessonUrl } from "@/lib/course-builder-ui-core";
import { shrinkLessonImage } from "@/lib/lesson-image-client";
import { parseLessonUrl } from "@/lib/lesson-core";
import { lessonImagePath, lessonImageRules, lessonImageWidths, lessonTextColors, type LessonImageWidth, type RichDoc } from "@/lib/lesson-rich-text";
import { tenantFetch } from "@/lib/tenant-fetch";

const Align = Extension.create({
  name: "align",
  addGlobalAttributes: () => [{
    types: ["paragraph", "heading"],
    attributes: {
      align: {
        default: null,
        parseHTML: (element) => element.dataset.align === "center" || element.style.textAlign === "center" ? "center" : null,
        renderHTML: ({ align }) => align ? { "data-align": align } : {},
      },
    },
  }, {
    types: ["paragraph", "heading", "listItem"],
    attributes: { dir: { default: null, rendered: true, parseHTML: () => null, renderHTML: () => ({ dir: "auto" }) } },
  }],
});

const TextColor = Mark.create({
  name: "textColor",
  addAttributes: () => ({ color: { default: "primary", parseHTML: (element) => element.dataset.color, renderHTML: ({ color }) => ({ "data-color": color }) } }),
  parseHTML: () => lessonTextColors.map((color) => ({ tag: `span[data-color="${color}"]` })),
  renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
});

const LessonImage = Node.create<{ courseId: string; lessonId: string }>({
  name: "image",
  group: "block",
  draggable: true,
  addOptions: () => ({ courseId: "", lessonId: "" }),
  addAttributes: () => ({
    imageId: { default: null, parseHTML: (element) => element.dataset.image, renderHTML: ({ imageId }) => ({ "data-image": imageId }) },
    alt: { default: "" },
    width: { default: "full", parseHTML: (element) => element.dataset.width, renderHTML: ({ width }) => ({ "data-width": width }) },
  }),
  // Alleen afbeeldingen van deze les: een afbeelding uit een andere les of van een website mag niet mee.
  parseHTML() {
    return [{ tag: `img[data-lesson="${this.options.lessonId}"]` }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const { courseId, lessonId } = this.options;
    return ["img", mergeAttributes(HTMLAttributes, { "data-lesson": lessonId, src: lessonImagePath(courseId, lessonId, node.attrs.imageId) })];
  },
});

type Panel =
  | { kind: "link"; href: string; error?: string }
  | { kind: "image"; file: File | null; pasted: boolean; editing: boolean; alt: string; decorative: boolean; width: LessonImageWidth; error?: string };

function ToolButton({ icon, label, text, pressed, disabled, color, onClick }: {
  icon?: UiIconName; label: string; text?: string; pressed?: boolean; disabled?: boolean; color?: string; onClick(): void;
}) {
  return (
    <button type="button" className="rich-toolbar__button" aria-label={text ? undefined : label} title={label} aria-pressed={pressed}
      // Een uitgeschakelde knop blijft bereikbaar met de pijltjes, zoals bij een werkbalk hoort.
      aria-disabled={disabled || undefined} tabIndex={-1} data-color={color}
      onMouseDown={(event) => event.preventDefault()} onClick={() => { if (!disabled) onClick(); }}>
      {icon ? <UiIcon name={icon} /> : null}{text}
      {color ? <span aria-hidden="true">A</span> : null}
    </button>
  );
}

export function LessonRichTextEditor({ courseId, lessonId, initial, disabled, labelId, describedBy, onChange }: {
  courseId: string; lessonId: string; initial: RichDoc; disabled: boolean; labelId: string; describedBy?: string; onChange(doc: unknown): void;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const toolbar = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const openImage = (file: File | null) => setPanel({ kind: "image", file, pasted: file !== null, editing: false, alt: "", decorative: false, width: "full" });
  const imageFile = (files?: FileList | null) => [...files ?? []].find((file) => file.type.startsWith("image/"));

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    autofocus: "start",
    content: initial,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false,
        link: {
          openOnClick: false, defaultProtocol: "https",
          isAllowedUri: (href) => { const url = parseLessonUrl(href); return url.valid && url.value !== null; },
        },
      }),
      Align, TextColor, LessonImage.configure({ courseId, lessonId }),
    ],
    editorProps: {
      attributes: {
        class: "lesson-rich-text", role: "textbox", "aria-multiline": "true", "aria-labelledby": labelId,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      },
      // De editor slikt Escape anders in; zo sluit de lade ermee, met de vraag over niet-opgeslagen werk.
      handleDOMEvents: { keydown: (_view, event) => event.key === "Escape" },
      handleKeyDown: (_view, event) => {
        if (!event.altKey || event.key !== "F10") return false;
        toolbar.current?.querySelector<HTMLElement>("button")?.focus();
        return true;
      },
      // Een tabel wordt gewone tekst: houd de cellen van één rij uit elkaar.
      transformPastedHTML: (html) => html.replace(/<\/t[dh]>(?=\s*<t[dh])/gi, " | $&"),
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData("text/html") ?? "";
        const file = imageFile(event.clipboardData?.files);
        if (file && !html) {
          openImage(file);
          return true;
        }
        const lost = [
          /<img(?![^>]*data-lesson=)/i.test(html) || /<v:imagedata/i.test(html)
            ? t("De afbeeldingen zijn niet meegekomen. Voeg ze toe met de knop Afbeelding.", "Görseller aktarılmadı. Görsel düğmesiyle ekleyin.") : "",
          /<table/i.test(html)
            ? t("Een tabel is gewone tekst geworden. Kijk de tekst na.", "Tablo düz metne dönüştü. Metni kontrol edin.") : "",
        ].filter(Boolean).join(" ");
        setNotice(lost || null);
        return false;
      },
      handleDrop: (_view, event) => {
        const file = imageFile(event.dataTransfer?.files);
        if (!file) return false;
        event.preventDefault();
        openImage(file);
        return true;
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      heading: current.isActive("heading", { level: 2 }), subheading: current.isActive("heading", { level: 3 }),
      bold: current.isActive("bold"), italic: current.isActive("italic"),
      color: lessonTextColors.find((color) => current.isActive("textColor", { color })),
      bullets: current.isActive("bulletList"), numbers: current.isActive("orderedList"),
      center: current.isActive({ align: "center" }), note: current.isActive("blockquote"),
      link: current.isActive("link"), image: current.isActive("image"),
      undo: current.can().undo(), redo: current.can().redo(),
    } : null,
  });
  if (!editor || !state) return <div className="rich-editor rich-editor--loading" aria-busy="true" />;

  const chain = () => editor.chain().focus();
  const colorNames = {
    primary: t("Tekst in de hoofdkleur", "Ana renkte metin"),
    accent: t("Tekst in de accentkleur", "Vurgu renginde metin"),
    danger: t("Tekst in rood", "Kırmızı metin"),
  };
  const closePanel = () => { setPanel(null); editor.commands.focus(); };

  function toolbarKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      // Niet de hele lade sluiten: Escape gaat van de werkbalk terug naar de tekst.
      event.preventDefault();
      event.stopPropagation();
      editor!.commands.focus();
      return;
    }
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>("button")];
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: -1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    buttons.at(target % buttons.length)?.focus();
  }

  function saveLink(current: Extract<Panel, { kind: "link" }>) {
    const url = validateLessonUrl(current.href, language);
    if (!url.valid) return setPanel({ ...current, error: url.error });
    const link = chain().extendMarkRange("link");
    if (!url.value.href) link.unsetLink().run();
    else if (editor!.state.selection.empty && !state!.link) {
      link.insertContent({ type: "text", text: url.value.hostname ?? url.value.href, marks: [{ type: "link", attrs: { href: url.value.href } }] }).run();
    } else link.setLink({ href: url.value.href }).run();
    setPanel(null);
  }

  async function saveImage(current: Extract<Panel, { kind: "image" }>) {
    const alt = current.decorative ? "" : current.alt.trim();
    const fail = (error: string) => setPanel({ ...current, error });
    if (!current.editing && !current.file) return fail(t("Kies een afbeelding.", "Bir görsel seçin."));
    if (!alt && !current.decorative) return fail(t("Beschrijf de afbeelding, of kies dat ze alleen versiering is.", "Görseli açıklayın veya yalnızca süsleme olduğunu seçin."));
    if (current.editing) {
      chain().updateAttributes("image", { alt, width: current.width }).run();
      return setPanel(null);
    }
    setUploading(true);
    try {
      const image = await shrinkLessonImage(current.file!);
      if (!image) return fail(t("Deze afbeelding kan niet geopend worden. Kies een JPG-, PNG- of WebP-bestand.", "Bu görsel açılamıyor. JPG, PNG veya WebP dosyası seçin."));
      const response = await tenantFetch(lessonImagePath(courseId, lessonId), { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: image });
      const body = await response.json().catch(() => null) as { id?: string; error?: string } | null;
      if (!response.ok || !body?.id) {
        return fail(body?.error === "too_many_images"
          ? t(`Een les kan hoogstens ${lessonImageRules.maxPerLesson} afbeeldingen bevatten.`, `Bir derste en fazla ${lessonImageRules.maxPerLesson} görsel olabilir.`)
          : body?.error === "published_course_structure_locked"
            ? t("Zet de cursus offline om afbeeldingen toe te voegen.", "Görsel eklemek için kursu yayından kaldırın.")
            : t("De afbeelding is niet opgeslagen. Probeer het opnieuw.", "Görsel kaydedilemedi. Yeniden deneyin."));
      }
      chain().insertContent([{ type: "image", attrs: { imageId: body.id, alt, width: current.width } }, { type: "paragraph" }]).run();
      setPanel(null);
    } catch {
      fail(t("De afbeelding is niet opgeslagen. Controleer je verbinding en probeer het opnieuw.", "Görsel kaydedilemedi. Bağlantınızı kontrol edip yeniden deneyin."));
    } finally {
      setUploading(false);
    }
  }

  const imageAttributes = editor.getAttributes("image") as { alt?: string; width?: LessonImageWidth };
  const widthNames = { small: t("Klein", "Küçük"), half: t("Half", "Yarım"), full: t("Volle breedte", "Tam genişlik") };

  return (
    <div className="rich-editor">
      <div className="rich-toolbar" role="toolbar" aria-label={t("Opmaak", "Biçimlendirme")} ref={toolbar} onKeyDown={toolbarKeys}>
        <ToolGroup first>
          <ToolButton label={t("Kop", "Başlık")} text={t("Kop", "Başlık")} pressed={state.heading} onClick={() => chain().toggleHeading({ level: 2 }).run()} />
          <ToolButton label={t("Tussenkop", "Alt başlık")} text={t("Tussenkop", "Alt başlık")} pressed={state.subheading} onClick={() => chain().toggleHeading({ level: 3 }).run()} />
        </ToolGroup>
        <ToolGroup>
          <ToolButton icon="bold" label={t("Vet", "Kalın")} pressed={state.bold} onClick={() => chain().toggleBold().run()} />
          <ToolButton icon="italic" label={t("Cursief", "İtalik")} pressed={state.italic} onClick={() => chain().toggleItalic().run()} />
          {lessonTextColors.map((color) => (
            <ToolButton key={color} color={color} label={colorNames[color]} pressed={state.color === color}
              onClick={() => (state.color === color ? chain().unsetMark("textColor") : chain().setMark("textColor", { color })).run()} />
          ))}
        </ToolGroup>
        <ToolGroup>
          <ToolButton icon="listBullets" label={t("Lijst met punten", "Madde listesi")} pressed={state.bullets} onClick={() => chain().toggleBulletList().run()} />
          <ToolButton icon="listNumbers" label={t("Genummerde lijst", "Numaralı liste")} pressed={state.numbers} onClick={() => chain().toggleOrderedList().run()} />
          <ToolButton icon="alignCenter" label={t("In het midden", "Ortala")} pressed={state.center} onClick={() => toggleCenter(editor, state.center)} />
          <ToolButton icon="noteBox" label={t("Kader", "Kutu")} pressed={state.note} onClick={() => chain().toggleBlockquote().run()} />
        </ToolGroup>
        <ToolGroup>
          <ToolButton icon="link" label={t("Link", "Bağlantı")} pressed={state.link}
            onClick={() => setPanel({ kind: "link", href: (editor.getAttributes("link").href as string | undefined) ?? "" })} />
          <ToolButton icon="image" text={t("Afbeelding", "Görsel")} label={t("Afbeelding", "Görsel")} pressed={state.image}
            onClick={() => state.image
              ? setPanel({ kind: "image", file: null, pasted: false, editing: true, alt: imageAttributes.alt ?? "", decorative: !imageAttributes.alt, width: imageAttributes.width ?? "full" })
              : openImage(null)} />
        </ToolGroup>
        <ToolGroup>
          <ToolButton icon="clearFormat" label={t("Opmaak wissen", "Biçimi temizle")} onClick={() => chain().unsetAllMarks().clearNodes().updateAttributes("paragraph", { align: null }).run()} />
          <ToolButton icon="undo" label={t("Ongedaan maken", "Geri al")} disabled={!state.undo} onClick={() => chain().undo().run()} />
          <ToolButton icon="redo" label={t("Opnieuw", "Yinele")} disabled={!state.redo} onClick={() => chain().redo().run()} />
        </ToolGroup>
      </div>

      {panel ? (
        <div className="rich-panel" role="group" aria-label={panel.kind === "link" ? t("Link", "Bağlantı") : t("Afbeelding", "Görsel")}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !uploading) { event.preventDefault(); event.stopPropagation(); closePanel(); }
            // Enter mag niet de hele les opslaan.
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              if (panel.kind === "link") saveLink(panel);
              else if (event.target.type === "text" && !uploading) void saveImage(panel);
            }
          }}>
          {panel.kind === "link" ? (
            <div className="form-field">
              <label htmlFor={`${labelId}-link`}>{t("Webadres (https)", "Web adresi (https)")}</label>
              <input id={`${labelId}-link`} type="url" autoFocus maxLength={2048} placeholder="https://…" value={panel.href}
                onChange={(event) => setPanel({ kind: "link", href: event.target.value })} />
              <p className="form-hint">{t("Maak het veld leeg om de link weg te halen.", "Bağlantıyı kaldırmak için alanı boş bırakın.")}</p>
            </div>
          ) : (
            <>
              {panel.editing ? null : (
                <div className="form-field">
                  <label htmlFor={`${labelId}-image`}>{t("Bestand", "Dosya")}</label>
                  {panel.pasted ? <p>{panel.file?.name}</p> : (
                    <FilePicker id={`${labelId}-image`} accept=".jpg,.jpeg,.png,.webp" disabled={uploading}
                      onChange={(event) => setPanel({ ...panel, file: event.currentTarget.files?.[0] ?? null, error: undefined })} />
                  )}
                </div>
              )}
              <div className="form-field">
                <label htmlFor={`${labelId}-alt`}>{t("Wat is er te zien?", "Görselde ne var?")}</label>
                <input id={`${labelId}-alt`} type="text" maxLength={lessonImageRules.altMax} value={panel.alt} disabled={panel.decorative || uploading}
                  onChange={(event) => setPanel({ ...panel, alt: event.target.value, error: undefined })} />
                <p className="form-hint">{t("Voor leerlingen die de afbeelding niet kunnen zien.", "Görseli göremeyen öğrenciler için.")}</p>
              </div>
              <label className="rich-panel__check">
                <input type="checkbox" checked={panel.decorative} disabled={uploading} onChange={(event) => setPanel({ ...panel, decorative: event.target.checked, error: undefined })} />
                {t("Alleen versiering", "Yalnızca süsleme")}
              </label>
              <fieldset className="rich-panel__widths" disabled={uploading}>
                <legend>{t("Breedte (op een telefoon altijd vol)", "Genişlik (telefonda her zaman tam)")}</legend>
                {lessonImageWidths.map((width) => (
                  <label key={width}>
                    <input type="radio" name={`${labelId}-width`} checked={panel.width === width} onChange={() => setPanel({ ...panel, width })} /> {widthNames[width]}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {panel.error ? <p className="field-error" role="alert">{panel.error}</p> : null}
          <div className="form-actions">
            <button type="button" className="secondary-action" disabled={uploading} onClick={closePanel}>{t("Annuleren", "İptal")}</button>
            <button type="button" className="primary-action" disabled={uploading} onClick={() => panel.kind === "link" ? saveLink(panel) : void saveImage(panel)}>
              {uploading ? t("Uploaden…", "Yükleniyor…") : panel.kind === "image" && !panel.editing ? t("Invoegen", "Ekle") : t("Toepassen", "Uygula")}
            </button>
          </div>
        </div>
      ) : null}
      {notice ? <p className="form-hint" role="status">{notice}</p> : null}
      <EditorContent editor={editor} />
    </div>
  );
}

function toggleCenter(editor: Editor, centered: boolean) {
  const align = centered ? null : "center";
  editor.chain().focus().updateAttributes("paragraph", { align }).updateAttributes("heading", { align }).run();
}

function ToolGroup({ children, first }: { children: ReactNode; first?: boolean }) {
  // De eerste knop is de enige Tab-stop; de pijltjes doen de rest.
  return <span className="rich-toolbar__group" ref={first ? (node) => { node?.querySelector("button")?.setAttribute("tabindex", "0"); } : undefined}>{children}</span>;
}
