// Copied from Emmenwood Designer, src/persistence/codec.ts at 9e81b76, and changed.
/**
 * Reading and writing .mnhd bytes: gzip detection, JSON parsing, the version check, migrations and
 * Valibot validation [FILE-01, FILE-02]. No I/O here; see files.ts.
 */

import * as v from "valibot";
import { type JsonObject, migrate } from "../model/migrations/index.ts";
import { envelopeSchema, FORMAT_VERSION, validateFile } from "../model/schema.ts";
import type { MnhdFile } from "../model/types.ts";

export type DecodeResult =
  | { ok: true; file: MnhdFile; gzipped: boolean; bytes: number; migratedFrom?: number }
  | { ok: false; message: string; details: string[] };

const GZIP_MAGIC = [0x1f, 0x8b] as const;

export function isGzip(bytes: Uint8Array): boolean {
  return bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1];
}

async function pipeThrough(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export const gunzip = (bytes: Uint8Array) => pipeThrough(bytes, new DecompressionStream("gzip"));
export const gzip = (bytes: Uint8Array) => pipeThrough(bytes, new CompressionStream("gzip"));

const fail = (message: string, details: string[] = []): DecodeResult => ({
  ok: false,
  message,
  details,
});

/** Decode a file's bytes. Never throws; a failure explains itself. */
export async function decodeFile(bytes: Uint8Array): Promise<DecodeResult> {
  const gzipped = isGzip(bytes);
  let text: string;
  try {
    const raw = gzipped ? await gunzip(bytes) : bytes;
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    return fail(
      gzipped ? "The file is damaged: it could not be decompressed." : "The file is not text.",
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return fail("This is not an Emmenwood Home Designer design: the file is not valid JSON.", [
      String(e),
    ]);
  }

  const envelope = v.safeParse(envelopeSchema, json);
  if (!envelope.success) {
    return fail(
      "This is not an Emmenwood Home Designer design.",
      envelope.issues.map((i) => `${v.getDotPath(i) ?? ""}: ${i.message}`),
    );
  }
  if (envelope.output.formatVersion > FORMAT_VERSION) {
    return fail(
      `This design was saved by a newer version of Emmenwood Home Designer (${envelope.output.appVersion}). ` +
        "Reload the app to update it, then open the file again.",
    );
  }

  const migrated = migrate(json as JsonObject);
  if (!migrated.ok)
    return fail("The file could not be upgraded to this version.", [migrated.message]);

  const valid = validateFile(migrated.file);
  if (!valid.ok) return fail("The file is damaged or incomplete.", valid.issues);
  return {
    ok: true,
    file: valid.file,
    gzipped,
    bytes: bytes.length,
    ...(migrated.from < FORMAT_VERSION ? { migratedFrom: migrated.from } : {}),
  };
}

/** Larger files, such as those with tracing images, are compressed. */
export const COMPRESS_OVER = 5 * 1024 * 1024;

/** Encode a file: plain, readable JSON, unless it's large. */
export async function encodeFile(file: MnhdFile, over = COMPRESS_OVER): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(`${JSON.stringify(file, null, 2)}\n`);
  return bytes.length > over ? gzip(bytes) : bytes;
}
