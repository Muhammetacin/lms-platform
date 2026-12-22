import assert from "node:assert/strict";
import test from "node:test";
import { ORGANIZATION_PERMISSION_ROLES } from "../src/lib/authorization-core.ts";
import { csvFile } from "../src/lib/school-export.ts";
import { streamFrom, zipFileName, zipSegment, zipStream, type ZipFile } from "../src/lib/zip-stream.ts";
import { readZip } from "./support-zip.ts";

async function collect(chunks: AsyncIterable<Uint8Array>) {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk);
  return Buffer.concat(parts);
}

test("only the directeur may download the whole school", () => {
  assert.equal(ORGANIZATION_PERMISSION_ROLES.EXPORT_ORGANIZATION, "OWNER");
});

test("a zip holds compressed, stored and empty files with Turkish names", async () => {
  const text = "Ayşe, Yusuf\r\n".repeat(200);
  const files: ZipFile[] = [
    { name: "tabellen/öğrenciler.csv", data: Buffer.from(text), compress: true },
    { name: "lesbestanden/1 Kurs/foto.png", data: Uint8Array.from([0, 255, 1, 2]) },
    { name: "leeg.txt", data: new Uint8Array(0) },
  ];
  const archive = await collect(zipStream(files));
  assert.ok(archive.length < text.length, "text is compressed");
  const read = readZip(archive);
  assert.deepEqual([...read.keys()], files.map(({ name }) => name));
  assert.equal(read.get("tabellen/öğrenciler.csv")?.toString(), text);
  assert.deepEqual([...read.get("lesbestanden/1 Kurs/foto.png")!], [0, 255, 1, 2]);
  assert.equal(readZip(await collect(zipStream([]))).size, 0);
});

test("names inside the zip can never leave their folder", () => {
  assert.equal(zipSegment("../../etc/passwd"), "etc passwd");
  assert.equal(zipSegment(".."), "-");
  assert.equal(zipSegment("  Les 1: Fatiha?\n"), "Les 1 Fatiha");
  assert.equal(zipSegment("a".repeat(200)).length, 80);
  assert.equal(zipFileName(`${"b".repeat(200)}.pdf`), `${"b".repeat(80)}.pdf`);
  assert.equal(zipFileName("..\\.pdf"), "-.pdf");
});

test("a failing file breaks the download off instead of finishing it", async () => {
  async function* failing(): AsyncGenerator<ZipFile> {
    yield { name: "a.txt", data: Buffer.from("a") };
    throw new Error("database gone");
  }
  let reported = 0;
  await assert.rejects(new Response(streamFrom(zipStream(failing()), () => { reported += 1; })).arrayBuffer());
  assert.equal(reported, 1);
});

test("CSV opens in Excel, neutralises formulas and shows Belgian time", () => {
  const text = Buffer.from(csvFile([["Naam", "Op"], ["=HYPERLINK(\"x\")", new Date("2026-07-01T10:00:00Z")], [true, null]], "nl")).toString();
  assert.ok(text.startsWith("\uFEFF"));
  assert.match(text, /"'=HYPERLINK\(""x""\)";"2026-07-01 12:00"\r\n/);
  assert.match(text, /"ja";\r\n$/);
});
