// Zet de onderdelen van pdf.js die de browser los ophaalt op ons eigen domein (de CSP laat geen ander toe).
import { cpSync, rmSync } from "node:fs";

const source = "node_modules/pdfjs-dist";
const target = "public/pdfjs";
rmSync(target, { recursive: true, force: true });
cpSync(`${source}/legacy/build/pdf.worker.min.mjs`, `${target}/pdf.worker.min.mjs`);
for (const folder of ["cmaps", "standard_fonts", "wasm"]) cpSync(`${source}/${folder}`, `${target}/${folder}`, { recursive: true });
