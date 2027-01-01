/** The starter house that comes with the app [FILE-06]. */

import { expect, test } from "bun:test";
import { thingsIn } from "../../src/derive/roomContents.ts";
import { hintsFor } from "../../src/hints/index.ts";
import type { Variant } from "../../src/model/types.ts";
import { decodeFile } from "../../src/persistence/codec.ts";
import { drive } from "../tools/drive.ts";
import { home } from "./home.ts";

test("the starter house opens, with nothing to complain about", async () => {
  const file = Bun.file(`${import.meta.dir}/../../public/templates/starter.mnhd`);
  const r = await decodeFile(new Uint8Array(await file.arrayBuffer()));
  if (!r.ok) throw new Error(r.message);
  const h = home(drive(r.file.design));
  expect(h.problems()).toEqual([]);
  expect(hintsFor(h.variant() as Variant).map((x) => x.message)).toEqual([]);
  expect(Object.values(h.d.level().rooms).map((x) => x.name)).toContain("Main bedroom");
  const things: string[] = thingsIn(h.d.level()).map((t) => t.what);
  for (const t of ["toilet", "tub", "range", "refrigerator", "sink:double"])
    expect(things).toContain(t);
  for (const to of [
    [11, 7],
    [26, 18],
    [35, 20],
    [31, 5],
  ] as [number, number][])
    expect(h.walkTo(to, 0, [14, -14])).toBeLessThan(75);
  h.extent();
});
