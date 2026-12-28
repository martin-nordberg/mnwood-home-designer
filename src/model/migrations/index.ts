// Copied from Emmenwood Designer, src/model/migrations/index.ts at 9e81b76, and changed.
/**
 * File migrations: one step per version, `migrations[n]` turns a version-n file into
 * version n+1. Steps work on plain JSON (they run before validation), must be pure, and each
 * gets a sample file under tests/fixtures/migrations/ from the `phase-1` tag on.
 */

import { FORMAT_VERSION } from "../schema.ts";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
export type MigrationStep = (file: JsonObject) => JsonObject;

/** Keyed by the version a step upgrades *from*. Empty while version 1 is current. */
export const migrations: Record<number, MigrationStep> = {};

export type MigrationResult =
  { ok: true; file: JsonObject; from: number } | { ok: false; message: string };

export function migrate(
  file: JsonObject,
  steps: Record<number, MigrationStep> = migrations,
  target = FORMAT_VERSION,
): MigrationResult {
  const from = file.formatVersion;
  if (typeof from !== "number" || !Number.isInteger(from) || from < 1)
    return { ok: false, message: "The file has no valid format version." };
  if (from > target) return { ok: false, message: "newer" };
  let current = file;
  for (let v = from; v < target; v++) {
    const step = steps[v];
    if (!step) return { ok: false, message: `No migration from format version ${v}.` };
    current = { ...step(current), formatVersion: v + 1 };
  }
  return { ok: true, file: current, from };
}
