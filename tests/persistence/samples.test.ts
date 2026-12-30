/** Files saved since the end of Phase 1 keep opening (R-12): one frozen sample per version. */

import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { FORMAT_VERSION } from "../../src/model/schema.ts";
import type { Level } from "../../src/model/types.ts";
import { decodeFile } from "../../src/persistence/codec.ts";

const DIR = `${import.meta.dir}/../fixtures/migrations`;

for (const name of readdirSync(DIR))
  test(`${name} still opens, with everything in it`, async () => {
    const r = await decodeFile(new Uint8Array(await Bun.file(`${DIR}/${name}`).arrayBuffer()));
    if (!r.ok) throw new Error(`${r.message} ${r.details?.join() ?? ""}`);
    expect(r.file.formatVersion).toBe(FORMAT_VERSION);
    const [variant] = Object.values(r.file.design.variants);
    const [house] = Object.values(variant?.buildings ?? {});
    const level = house?.levels[house.firstFloor] as Level;
    expect(Object.values(level.rooms).map((x) => x.name)).toContain("Main bedroom");
    expect(roomAreas(level).size).toBe(8);
    expect(Object.keys(level.openings)).toHaveLength(19);
  });

test("there's a sample of every version", () => {
  const versions = readdirSync(DIR).map((n) => Number(/^v(\d+)/.exec(n)?.[1]));
  for (let v = 1; v < FORMAT_VERSION; v++) expect(versions).toContain(v);
  expect(versions).toContain(1);
});
