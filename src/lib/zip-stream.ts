import { promisify } from "node:util";
import { crc32, deflateRaw } from "node:zlib";

const deflate = promisify(deflateRaw);
const MAX_UINT32 = 0xffffffff;
const MAX_UINT16 = 0xffff;
const FLAG_UTF8 = 0x0800;

export type ZipFile = { name: string; data: Uint8Array; /** Text only: images, video and pdf are already compressed. */ compress?: boolean };

function dosTime(date: Date) {
  const time = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1);
  const day = ((Math.max(1980, date.getUTCFullYear()) - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  return { time, day };
}

/**
 * LMS-180 (#259): writes a zip piece by piece, so only one file at a time is in memory.
 * ZIP64 records are added when an archive passes 4 GB or 65,535 files.
 */
export async function* zipStream(files: AsyncIterable<ZipFile> | Iterable<ZipFile>, now = new Date()): AsyncGenerator<Uint8Array> {
  const { time, day } = dosTime(now);
  const central: Buffer[] = [];
  let offset = 0;

  for await (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const body = file.compress ? await deflate(file.data) : file.data;
    const method = file.compress ? 8 : 0;
    const crc = crc32(file.data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(FLAG_UTF8, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);

    const far = offset >= MAX_UINT32;
    const extra = Buffer.alloc(far ? 12 : 0);
    if (far) {
      extra.writeUInt16LE(0x0001, 0);
      extra.writeUInt16LE(8, 2);
      extra.writeBigUInt64LE(BigInt(offset), 4);
    }
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(far ? 45 : 20, 4);
    entry.writeUInt16LE(far ? 45 : 20, 6);
    local.copy(entry, 8, 6, 28);
    entry.writeUInt16LE(extra.length, 30);
    entry.writeUInt32LE(far ? MAX_UINT32 : offset, 42);
    central.push(entry, name, extra);

    yield Buffer.concat([local, name]);
    if (body.length > 0) yield body;
    offset += local.length + name.length + body.length;
  }

  const count = central.length / 3;
  const directory = Buffer.concat(central);
  yield directory;

  const zip64 = offset >= MAX_UINT32 || directory.length >= MAX_UINT32 || count >= MAX_UINT16;
  if (zip64) {
    const end64 = Buffer.alloc(76);
    end64.writeUInt32LE(0x06064b50, 0);
    end64.writeBigUInt64LE(BigInt(44), 4);
    end64.writeUInt16LE(45, 12);
    end64.writeUInt16LE(45, 14);
    end64.writeBigUInt64LE(BigInt(count), 24);
    end64.writeBigUInt64LE(BigInt(count), 32);
    end64.writeBigUInt64LE(BigInt(directory.length), 40);
    end64.writeBigUInt64LE(BigInt(offset), 48);
    end64.writeUInt32LE(0x07064b50, 56);
    end64.writeBigUInt64LE(BigInt(offset + directory.length), 64);
    end64.writeUInt32LE(1, 72);
    yield end64;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(zip64 ? MAX_UINT16 : count, 8);
  end.writeUInt16LE(zip64 ? MAX_UINT16 : count, 10);
  end.writeUInt32LE(zip64 ? MAX_UINT32 : directory.length, 12);
  end.writeUInt32LE(zip64 ? MAX_UINT32 : offset, 16);
  yield end;
}

/** One safe path segment: no folders, no characters Windows refuses, never empty or "..". */
export function zipSegment(value: string, maximum = 80): string {
  const cleaned = value.normalize("NFC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").trim();
  const short = [...cleaned].slice(0, maximum).join("").replace(/^[. ]+|[. ]+$/g, "");
  return short || "-";
}

/** Keeps the extension when a long file name is cut. */
export function zipFileName(value: string): string {
  const extension = /\.[a-z0-9]{1,8}$/i.exec(value)?.[0] ?? "";
  return `${zipSegment(value.slice(0, value.length - extension.length))}${extension}`;
}

export function streamFrom(chunks: AsyncGenerator<Uint8Array>, onError: (error: unknown) => void): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await chunks.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        // The download breaks off, so the browser never presents half an export as complete.
        onError(error);
        controller.error(error);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
}
