import { describe, expect, test } from "bun:test";
import { updateWall } from "../../src/commands/walls.ts";
import { postsAlong } from "../../src/derive/posts.ts";
import { pickPlan } from "../../src/plan/pick.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "../tools/drive.ts";

const room = () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [30, 20]);
  return d;
};
const styles = (d: ReturnType<typeof drive>, id: string) =>
  levelPrimitives(d.level()).flatMap((p) => (p.id.startsWith(`wall:${id}:`) ? [p.style] : []));

describe("kinds of wall", () => {
  test("a divider makes two rooms, takes no space, and can be picked [WALL-08]", () => {
    const d = room();
    const [whole] = d.areas() as [number];
    d.use("wall");
    d.session.ui.setDrawing({ kind: "divider" });
    d.drag([12, 0], [12, 20]);
    const [id, wall] = Object.entries(d.level().walls)[4] as [string, { kind: string }];
    expect(wall.kind).toBe("divider");
    expect(d.areas()).toHaveLength(2);
    expect(d.areas().reduce((a, b) => a + b)).toBeCloseTo(whole, 6);
    expect(styles(d, id)).toEqual(["dashed"]);
    expect(pickPlan(d.level(), [146, 120], 3)).toEqual({ kind: "wall", id });
    // A real wall drawn there takes its place.
    d.session.ui.setDrawing({ kind: "auto" });
    d.drag([12, 0], [12, 20]);
    expect(Object.values(d.level().walls).map((w) => w.kind)).toEqual([
      ...Array(4).fill("exterior"),
      "interior",
    ]);
  });

  test("half walls, railings and glazed walls look different [WALL-07, WALL-12]", () => {
    const d = room();
    const { buildingId, levelId } = d.session.place();
    const at = { building: buildingId as string, level: levelId as string };
    const [id] = Object.keys(d.level().walls) as [string];
    const as = (kind: "half" | "railing" | "glazed") => {
      d.session.store.dispatch(updateWall, { ...at, ids: [id], kind });
      return styles(d, id);
    };
    expect(as("half")).toEqual(["low"]);
    expect(as("railing")).toEqual(["low", "thin"]);
    expect(as("glazed")).toEqual(["low", "thin", "wall"]);
    expect(d.areas()).toHaveLength(1);
  });

  test("glazed walls have a post at least every 4 ft, at both ends too", () => {
    expect(postsAlong(99.5)).toEqual([1.75, 49.75, 97.75]);
    expect(postsAlong(5)).toEqual([2.5]);
    const p = postsAlong(300);
    expect(p).toHaveLength(8);
    expect(p[0]).toBe(1.75);
    expect(p.at(-1)).toBeCloseTo(298.25, 9);
  });
});
