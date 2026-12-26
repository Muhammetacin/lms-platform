"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";

const zoomLevels = [1, 1.5, 2, 3];
// Safari op de iPhone tekent niets op een canvas van meer dan 16,7 miljoen pixels.
const maxCanvasPixels = 16_000_000;

/** Tekent een PDF bladzijde per bladzijde: Safari op de iPhone toont in een kader alleen de eerste. */
export function PdfViewer({ source, language }: { source: string; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<{ document: PDFDocumentProxy; ratio: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let closed = false;
    let stop: (() => Promise<void>) | undefined;
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (closed) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({
          url: source,
          disableRange: true, // Elk stukje zou het hele bestand opnieuw uit de database lezen.
          cMapUrl: "/pdfjs/cmaps/",
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          wasmUrl: "/pdfjs/wasm/",
          useWasm: false, // De CSP laat geen WebAssembly toe; pdf.js heeft een versie in JavaScript.
        });
        stop = () => task.destroy();
        const document = await task.promise;
        const { width, height } = (await document.getPage(1)).getViewport({ scale: 1 });
        if (!closed) setPdf({ document, ratio: width / height });
      } catch {
        if (!closed) setFailed(true);
      }
    })();
    return () => {
      closed = true;
      void stop?.();
    };
  }, [source]);

  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages) return;
    const observer = new ResizeObserver(() => setWidth(pages.clientWidth));
    observer.observe(pages);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="pdf-viewer">
      <div className="pdf-viewer__tools" role="group" aria-label={t("Grootte", "Boyut")}>
        <button type="button" className="secondary-action" aria-label={t("Kleiner", "Küçült")} disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
        <span role="status">{zoomLevels[zoom]! * 100}%</span>
        <button type="button" className="secondary-action" aria-label={t("Groter", "Büyüt")} disabled={zoom === zoomLevels.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
      </div>
      <div ref={pagesRef} className="pdf-viewer__pages" tabIndex={0} role="region" aria-label={t("Bladzijden", "Sayfalar")}>
        {failed ? <p role="alert">{t("Dit document kan niet getoond worden. Vraag je leraar om hulp.", "Bu belge gösterilemiyor. Öğretmeninizden yardım isteyin.")}</p>
          : !pdf ? <p role="status">{t("Document wordt geladen…", "Belge yükleniyor…")}</p>
          : width > 0 && Array.from({ length: pdf.document.numPages }, (_, index) => (
            <PdfPage key={index} document={pdf.document} ratio={pdf.ratio} number={index + 1} width={Math.floor(width * zoomLevels[zoom]!)} language={language} />
          ))}
      </div>
    </div>
  );
}

function PdfPage({ document, ratio: firstRatio, number, width, language }: { document: PDFDocumentProxy; ratio: number; number: number; width: number; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const frameRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(firstRatio);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);

  // Alleen bladzijden rond het scherm staan in het geheugen: een telefoon kan er geen zestig tegelijk aan.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver((entries) => setNear(entries.at(-1)!.isIntersecting), { root: frame.parentElement, rootMargin: "100% 0px" });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!near || !canvas) return;
    let closed = false;
    let stop: (() => void) | undefined;
    void (async () => {
      try {
        const page = await document.getPage(number);
        if (closed) return;
        const size = page.getViewport({ scale: 1 });
        setRatio(size.width / size.height);
        const wanted = width * Math.min(window.devicePixelRatio, 2) / size.width;
        const viewport = page.getViewport({ scale: Math.min(wanted, Math.sqrt(maxCanvasPixels / (size.width * size.height))) });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const render = page.render({ canvas, viewport });
        stop = () => render.cancel();
        await render.promise;
        const content = await page.getTextContent();
        if (!closed) setText(content.items.map((item) => "str" in item ? item.str : "").join(" "));
      } catch {
        if (!closed) setFailed(true);
      }
    })();
    return () => {
      closed = true;
      stop?.();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [document, near, number, width]);

  return (
    <figure ref={frameRef} className="pdf-viewer__page" style={{ width }}>
      <canvas ref={canvasRef} aria-hidden style={{ aspectRatio: ratio }} />
      <figcaption>{t(`Bladzijde ${number} van ${document.numPages}`, `Sayfa ${number} / ${document.numPages}`)}</figcaption>
      {failed ? <p role="alert">{t("Deze bladzijde kan niet getoond worden.", "Bu sayfa gösterilemiyor.")}</p> : null}
      {text ? <p className="visually-hidden">{text}</p> : null}
    </figure>
  );
}
