import { beforeAll, describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Kernel } from "../../src/geometry/kernel/interface.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { SolidsReply, SolidsRequest } from "../../src/geometry/worker.ts";
import type { Variant } from "../../src/model/types.ts";
import { House } from "../../src/render/house.ts";
import type { SolidMaker } from "../../src/render/solidSource.ts";
import { SlotTable } from "../../src/render/surfaces.ts";

let k: Kernel;
beforeAll(async () => {
  k = await createManifoldKernel();
});

/** Works like the worker, but replies when it's told to. */
function handMaker() {
  let listen: (r: SolidsReply) => void = () => {};
  const sent: SolidsRequest[] = [];
  const maker: SolidMaker = {
    send: (r) => void sent.push(r),
    onReply: (l) => {
      listen = l;
    },
    dispose() {},
  };
  return {
    maker,
    sent,
    reply() {
      const r = sent.shift();
      if (r) listen({ done: r.jobs.map(({ key, spec }) => ({ key, mesh: buildSolid(k, spec) })) });
    },
  };
}
const demo = () => Object.values(demoHouse().variants)[0] as Variant;
/** The same variant with one node of the first floor moved. */
function moved(v: Variant, node: string, dx: number): Variant {
  const [id, b] = Object.entries(v.buildings)[0] as [string, Variant["buildings"][string]];
  const level = b.levels[b.firstFloor] as (typeof b.levels)[string];
  const n = level.nodes[node] as { x: number; y: number };
  const next = { ...level, nodes: { ...level.nodes, [node]: { ...n, x: n.x + dx } } };
  return {
    ...v,
    buildings: { ...v.buildings, [id]: { ...b, levels: { ...b.levels, [b.firstFloor]: next } } },
  };
}

describe("the scene (design §10.3) [VIEW-04]", () => {
  test("bounds are known before the meshes come, and meshes show when they do", () => {
    const h = handMaker();
    let changes = 0;
    const house = new House(h.maker, () => changes++);
    house.sync(demo());
    expect(house.meshes()).toHaveLength(0);
    expect(house.bounds().max.x).toBeGreaterThan(400);
    expect(house.settled).toBe(false);
    h.reply();
    expect(house.settled).toBe(true);
    expect(changes).toBe(1);
    expect(house.meshes().length).toBeGreaterThan(50);
    const kinds = new Set(house.meshes().flatMap((m) => m.userData.item?.kind ?? []));
    expect(kinds).toEqual(new Set(["wall", "opening", "room", "stair", "roof"]));
  });

  test("an edit makes only what changed, and the old shape stays until then", () => {
    const h = handMaker();
    const house = new House(h.maker, () => {});
    const v = demo();
    house.sync(v);
    h.reply();
    const [node] = Object.keys(
      Object.values(Object.values(v.buildings)[0]?.levels ?? {})[0]?.nodes ?? {},
    ) as [string];
    const before = house.meshes().length;
    house.sync(moved(v, node, 12));
    expect(h.sent[0]?.jobs.length).toBeLessThan(18); // walls, openings, rooms with their ceilings, and the lawn
    expect(house.meshes()).toHaveLength(before);
    // Shapes passed by while the worker is busy are never made.
    for (const by of [13, 14, 15]) house.sync(moved(v, node, by));
    expect(h.sent).toHaveLength(1);
    h.reply();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]?.jobs.length).toBeLessThan(18); // walls, openings, and rooms with their ceilings
    h.reply();
    expect(house.settled).toBe(true);
    // Back to a shape that was let go: it's made again.
    house.sync(v);
    h.reply();
    expect(house.settled).toBe(true);
    house.dispose();
  });
});

describe("the surface table (ADR 0004) [COLOR-08]", () => {
  test("painting and marking change only their own entries, also after it grows", () => {
    const t = new SlotTable();
    const bases = Array.from({ length: 700 }, () => t.take());
    expect(new Set(bases).size).toBe(700);
    const last = bases.at(-1) as number;
    t.paint(last, [{ color: "#ff0000" }, { color: "#00ff00" }]);
    t.mark(last, "selected");
    const data = t.texture.image.data as Uint8Array;
    // A color and its mark, then the pattern's other color and its number, for each surface.
    const [first, , second] = [0, 4, 8].map((i) => [
      ...data.subarray(last * 4 + i, last * 4 + i + 4),
    ]);
    expect(first).toEqual([255, 0, 0, 255]);
    expect(second).toEqual([0, 255, 0, 255]);
    expect(data.length).toBeGreaterThan(last * 4 + 16);
    t.give(last);
    expect(t.take()).toBe(last);
  });
});
