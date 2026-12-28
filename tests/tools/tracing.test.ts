import { describe, expect, test } from "bun:test";
import { fitSize } from "../../src/app/images.ts";
import { removeTracing, setTracing, updateTracing } from "../../src/commands/tracing.ts";
import { duplicateVariant } from "../../src/commands/variants.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import { onTracing, tracingCorners } from "../../src/plan/tracing.ts";
import { drive } from "./drive.ts";

const asset = { name: "plan.png", width: 1000, height: 800, data: "data:image/webp;base64,AAAA" };
const tracing = {
  x: 360,
  y: 288,
  scale: 0.72,
  angle: 0,
  opacity: 0.5,
  locked: false,
  hidden: false,
};

const withImage = () => {
  const d = drive();
  const { buildingId, levelId } = d.session.place();
  const at = { building: buildingId as string, level: levelId as string };
  d.session.store.dispatch(setTracing, { ...at, id: "pic", asset, tracing });
  return { d, at };
};

describe("tracing over an image [FILE-07]", () => {
  test("its scale is set by marking a known length, and the first point stays", () => {
    const { d } = withImage();
    d.use("scaleImage");
    // 20 ft as it lies now, and really 30.
    d.click([10, 10], { shift: true });
    d.click([30, 10]);
    expect(d.session.tools.entry()).toBeDefined();
    expect(d.enter("30")).toBe(true);
    const t = d.level().tracing;
    expect(t?.scale).toBeCloseTo(1.08, 9);
    expect(t).toMatchObject({ x: 120 + 240 * 1.5, y: 120 + 168 * 1.5, locked: true });
    expect(d.session.ui.tool()).toBe("select");
  });

  test("it moves with a drag until it's locked", () => {
    const { d, at } = withImage();
    d.drag([10, 10], [12, 13]);
    expect(d.level().tracing).toMatchObject({ x: 384, y: 324 });
    expect(d.session.selection.one()).toMatchObject({ kind: "tracing" });
    d.session.store.dispatch(updateTracing, { ...at, change: { locked: true } });
    d.click([10, 10]);
    expect(d.session.selection.items()).toEqual([]);
    d.drag([10, 10], [20, 10]);
    expect(d.level().tracing?.x).toBe(384);
  });

  test("turned images know where they are", () => {
    const t = { ...tracing, asset: "pic", angle: 90 };
    expect(tracingCorners(t, asset)[0]?.map(Math.round)).toEqual([360 + 288, 288 - 360]);
    expect(onTracing([360, 288 + 350], t, asset)).toBe(true);
    expect(onTracing([360 + 350, 288], t, asset)).toBe(false);
  });

  test("variants share the picture, and it goes with the last one that uses it", () => {
    const { d, at } = withImage();
    const { store } = d.session;
    const first = store.currentVariant();
    store.dispatch(duplicateVariant, { from: first, id: "v2", name: "Two" });
    store.switchVariant("v2");
    store.dispatch(removeTracing, at);
    expect(Object.keys(store.current().assets)).toEqual(["pic"]);
    store.switchVariant(first);
    store.dispatch(removeTracing, at);
    expect(store.current().assets).toEqual({});
    store.undo();
    expect(Object.keys(store.current().assets)).toEqual(["pic"]);
  });

  test("a file may only hold real pictures", () => {
    const { d } = withImage();
    const file = JSON.parse(JSON.stringify(wrapFile(d.session.store.current())));
    expect(validateFile(file).ok).toBe(true);
    file.design.assets.pic.data = "data:image/svg+xml;base64,AAAA";
    expect(validateFile(file).ok).toBe(false);
    file.design.assets.pic.data = "https://example.com/x.png";
    expect(validateFile(file).ok).toBe(false);
  });

  test("huge pictures are made smaller", () => {
    expect(fitSize(8192, 4096)).toEqual([4096, 2048]);
    expect(fitSize(800, 600)).toEqual([800, 600]);
  });
});
