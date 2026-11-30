import { imageMediaType } from "./upload-body.ts";

const ooxml = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function uploadMediaType(bytes: Uint8Array) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const image = imageMediaType(bytes);
  if (image) return image;
  if (buffer.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  if (buffer.toString("ascii", 4, 8) === "ftyp") return "video/mp4";
  if (buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) &&
      buffer.subarray(0, 4096).includes("webm")) return "video/webm";
  if (buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) &&
      buffer.includes(Buffer.from("WordDocument", "utf16le"))) return "application/msword";
  if (buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) &&
      buffer.includes("[Content_Types].xml") && buffer.includes("word/document.xml")) return ooxml;
  return null;
}
