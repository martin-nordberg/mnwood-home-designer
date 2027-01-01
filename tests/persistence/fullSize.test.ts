/** Files at the size of NFR-02, with three variants and a tracing image [NFR-02, FILE-07]. */

import { expect, test } from "bun:test";
import { wrapFile } from "../../src/model/factory.ts";
import type { Variant } from "../../src/model/types.ts";
import { COMPRESS_OVER, decodeFile, encodeFile, isGzip } from "../../src/persistence/codec.ts";
import { fullSizeDesign } from "../../src/trials/fullSize.ts";

const design = fullSizeDesign();
const [id] = design.variantOrder as [string];
for (const copy of ["b", "c"]) {
  design.variants[copy] = { ...structuredClone(design.variants[id] as Variant), name: copy };
  design.variantOrder.push(copy);
}

test("a full-size file with three variants comes back whole, in little time", async () => {
  const t = performance.now();
  const bytes = await encodeFile(wrapFile(design));
  const r = await decodeFile(bytes);
  const took = performance.now() - t;
  expect(r.ok && r.file.design.variants).toEqual(design.variants);
  expect(bytes.length).toBeLessThan(COMPRESS_OVER);
  // About a tenth of a second on a quiet computer.
  expect(took).toBeLessThan(3000);
  console.log(`${(bytes.length / 1e6).toFixed(1)} MB in ${took.toFixed(0)} ms`);
});

test("a large one is compressed, and comes back the same", async () => {
  const big = structuredClone(design);
  big.meta.notes = Array.from({ length: 400_000 }, (_, i) => `line ${i} `).join("");
  const bytes = await encodeFile(wrapFile(big));
  expect(isGzip(bytes)).toBe(true);
  const r = await decodeFile(bytes);
  expect(r.ok && r.file.design.meta.notes === big.meta.notes).toBe(true);
  expect(r.ok && r.file.design.variants).toEqual(design.variants);
});
