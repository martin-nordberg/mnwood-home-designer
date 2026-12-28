import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { updateNote } from "../../src/commands/annotate.ts";
import { moveWall } from "../../src/commands/moveWall.ts";
import { deleteItems } from "../../src/commands/walls.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import { manualLine } from "../../src/plan/labels.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { angleOf } from "../../src/tools/shared.ts";
import { drive } from "./drive.ts";

type D = ReturnType<typeof drive>;
const at = (d: D) => {
  const { buildingId, levelId } = d.session.place();
  return { building: buildingId as string, level: levelId as string };
};
const labels = (d: D) => d.shapes().flatMap((s) => (s.kind === "label" ? [s.text] : []));

describe("measuring [DIM-04]", () => {
  test("goes from face to face, straight across", () => {
    const d = drive(demoHouse());
    d.use("measure");
    d.click([0.4, 10]);
    d.hover([15.8, 10.3]);
    // The living room's clear width.
    expect(labels(d)).toEqual(["15' 6 1/4\""]);
    d.click([15.8, 10.3]);
    expect(labels(d)).toEqual(["15' 6 1/4\""]);
    expect(d.session.tools.tool().prompt()).toContain("Enter: keep it");
    d.key("Enter");
    expect(Object.values(d.level().dims.manual)).toHaveLength(1);
    expect(labels(d)).toEqual([]);
  });

  test("corners win over faces, and Shift measures anywhere", () => {
    const d = drive(demoHouse());
    d.use("measure");
    d.drag([-0.2, -0.2], [40.2, 28.2]);
    expect(labels(d)).toEqual(["49' 7 11/16\""]);
    d.drag([5, 5], [8, 9], { shift: true });
    expect(labels(d)).toEqual(["5'"]);
  });
});

test("angles are shown to a tenth", () => {
  expect(angleOf([0, 0], [15.52, 10.81])).toBe(34.9);
  expect(angleOf([0, 0], [1, -1e-9])).toBe(0);
  expect(angleOf([0, 0], [0, -1])).toBe(270);
});

describe("dimensions of your own", () => {
  const withDim = () => {
    const d = drive(demoHouse());
    d.use("dimension");
    d.click([0.4, 10]);
    d.click([15.8, 10]);
    d.click([8, 12]);
    d.use("select");
    const [id] = Object.keys(d.level().dims.manual) as [string];
    return { d, id, dim: () => d.level().dims.manual[id] as NonNullable<unknown> as never };
  };

  test("are placed with a third click, and drawn with the others", () => {
    const { d, id } = withDim();
    const line = manualLine(d.level().dims.manual[id] as never);
    expect(line.value).toBeCloseTo(186.25, 6);
    expect(line.a[1]).toBeCloseTo(144, 6);
    const ids = (dims: boolean) =>
      levelPrimitives(d.level(), { dims }).filter((p) => p.id.startsWith(`dim:manual:${id}`));
    expect(ids(true)).toHaveLength(3);
    expect(ids(false)).toHaveLength(0);
  });

  test("follow the walls they're on, move sideways, and can be deleted", () => {
    const { d, id } = withDim();
    d.session.store.dispatch(moveWall, { ...at(d), id: "w5", by: -24 });
    expect(manualLine(d.level().dims.manual[id] as never).value).toBeCloseTo(210.25, 6);
    d.drag([8, 12], [8, 13]);
    expect(manualLine(d.level().dims.manual[id] as never).a[1]).toBeCloseTo(156, 6);
    d.session.store.dispatch(deleteItems, { ...at(d), dims: [id] });
    expect(d.level().dims.manual).toEqual({});
  });
});

test("notes are placed, moved, written in and saved", () => {
  const d = drive(demoHouse());
  d.use("note");
  d.click([32, 25]);
  const [id] = Object.keys(d.level().notes) as [string];
  expect(d.session.tools.tool().id).toBe("select");
  expect(d.session.ui.renaming()).toContain(id);
  d.session.store.dispatch(updateNote, { ...at(d), id, change: { text: "Sink here\nor there" } });
  d.drag([32, 25], [30, 24]);
  expect(d.level().notes[id]).toEqual({ x: 360, y: 288, text: "Sink here\nor there" });
  const texts = levelPrimitives(d.level()).filter((p) => p.style === "note");
  expect(texts).toHaveLength(2);
  const file = JSON.parse(JSON.stringify(wrapFile(d.session.store.current())));
  expect(validateFile(file)).toMatchObject({ ok: true });
});
