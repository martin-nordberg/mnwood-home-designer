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

const object = (x: Json | undefined): JsonObject =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? x : {};
const mapValues = (x: Json | undefined, f: (v: JsonObject) => JsonObject): JsonObject =>
  Object.fromEntries(Object.entries(object(x)).map(([k, v]) => [k, f(object(v))]));

/** Changes every building of every variant. */
const eachBuilding =
  (change: (b: JsonObject) => JsonObject): MigrationStep =>
  (file) => {
    const design = object(file.design);
    const variants = mapValues(design.variants, (variant) => ({
      ...variant,
      buildings: mapValues(variant.buildings, change),
    }));
    return { ...file, design: { ...design, variants } };
  };

const oneScheme = (): JsonObject => ({
  schemes: { first: { name: "Scheme 1", finishes: {} } },
  order: ["first"],
  active: "first",
});

/** Keyed by the version a step upgrades *from*. */
export const migrations: Record<number, MigrationStep> = {
  // Stairs.
  1: eachBuilding((b) => ({ ...b, stairs: {} })),
  // Roofs, dormers and chimneys.
  2: eachBuilding((b) => ({ ...b, roofs: {}, dormers: {}, chimneys: {} })),
  // Colors and schemes.
  3: (file) => {
    const design = object(file.design);
    const variants = mapValues(design.variants, (variant) => ({
      ...variant,
      schemes: { interior: oneScheme(), exterior: oneScheme() },
    }));
    return { ...file, design: { ...design, variants, colors: {} } };
  },
  // What's outdoors, and porches.
  4: (file) => {
    const design = object(file.design);
    const variants = mapValues(design.variants, (variant) => ({
      ...variant,
      site: { ...object(variant.site), features: {} },
      buildings: mapValues(variant.buildings, (b) => ({ ...b, platforms: {} })),
    }));
    return { ...file, design: { ...design, variants } };
  },
};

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
