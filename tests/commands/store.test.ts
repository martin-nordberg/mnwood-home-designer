// Copied from Emmenwood Designer, tests/commands/store.test.ts at 9e81b76, and changed.
import { describe, expect, test } from "bun:test";
import type { Patch } from "immer";
import { applyPatches } from "immer";
import { flush } from "solid-js";
import { defineCommand } from "../../src/commands/command.ts";
import { createModelStore, MIN_UNDO_DEPTH } from "../../src/commands/store.ts";
import { deleteBuilding, setMeta, setSite } from "../../src/commands/structure.ts";
import {
  addVariant,
  deleteVariant,
  duplicateVariant,
  renameVariant,
} from "../../src/commands/variants.ts";
import { newDesign } from "../../src/model/factory.ts";
import { seededIds } from "../../src/model/ids.ts";
import type { Design } from "../../src/model/types.ts";

const setOpacity = defineCommand<number>({
  id: "test.opacity",
  label: (v) => `Opacity ${v}`,
  apply(d, v) {
    if (v < 0 || v > 1) return { error: "out of range" };
    d.settings.dimTextSize = v;
    return undefined;
  },
});

const fresh = () => createModelStore(newDesign("Untitled", new Date(0), seededIds(1)));

describe("dispatch, undo and redo", () => {
  test("a command changes the model and can be undone and redone", () => {
    const s = fresh();
    const before = s.current();
    expect(s.dispatch(setMeta, { title: "Bookcase" }).ok).toBe(true);
    expect(s.current().meta.title).toBe("Bookcase");
    expect(s.current().settings).toBe(before.settings); // structural sharing
    expect(s.undo()).toBe(true);
    expect(s.current()).toEqual(before);
    expect(s.redo()).toBe(true);
    expect(s.current().meta.title).toBe("Bookcase");
  });

  test("a failing command changes nothing and records nothing", () => {
    const s = fresh();
    const r = s.dispatch(setOpacity, 2);
    expect(r).toEqual({ ok: false, error: "out of range" });
    flush();
    expect(s.canUndo()).toBe(false);
    expect(s.dispatch(deleteBuilding, { id: "ghost" }).ok).toBe(false);
  });

  test("a new command clears the redo stack", () => {
    const s = fresh();
    s.dispatch(setOpacity, 0.5);
    s.undo();
    s.dispatch(setOpacity, 0.25);
    expect(s.redo()).toBe(false);
  });

  test(`keeps at least ${MIN_UNDO_DEPTH} steps`, () => {
    const s = fresh();
    for (let i = 1; i <= 250; i++) s.dispatch(setMeta, { title: `T${i}` });
    let n = 0;
    while (s.undo()) n++;
    expect(n).toBe(250);
    expect(s.current().meta.title).toBe("Untitled");
  });

  test("the history lists labels and the undone count", () => {
    const s = fresh();
    s.dispatch(setMeta, { title: "A" });
    s.dispatch(setOpacity, 0.5);
    s.undo();
    flush();
    expect(s.history()).toEqual({ labels: ["Rename design", "Opacity 0.5"], undone: 1 });
    expect(s.canUndo()).toBe(true);
    expect(s.canRedo()).toBe(true);
  });
});

describe("groups", () => {
  test("several commands become one undo step", () => {
    const s = fresh();
    s.group("Set up", (d) => {
      d(setMeta, { title: "X" });
      d(setOpacity, 0.3);
      return true;
    });
    expect(s.current().meta.title).toBe("X");
    s.undo();
    expect(s.current().meta.title).toBe("Untitled");
    expect(s.current().settings.dimTextSize).toBe(13);
  });
  test("a failure inside a group rolls back all of it", () => {
    const s = fresh();
    const r = s.group("Bad", (d) => {
      d(setMeta, { title: "X" });
      d(setOpacity, 9);
      return true;
    });
    expect(r.ok).toBe(false);
    expect(s.current().meta.title).toBe("Untitled");
    expect(s.undo()).toBe(false);
  });
});

describe("previews (drag transactions)", () => {
  test("many previews commit as one undo step with only the net change", () => {
    const s = fresh();
    s.beginPreview();
    for (const v of [0.9, 0.8, 0.7, 0.6]) s.preview(setOpacity, v);
    expect(s.current().settings.dimTextSize).toBe(0.6);
    s.commit();
    flush();
    expect(s.history().labels).toEqual(["Opacity 0.6"]);
    s.undo();
    expect(s.current().settings.dimTextSize).toBe(13);
  });
  test("cancel restores the model and records nothing", () => {
    const s = fresh();
    const before = s.current();
    s.beginPreview();
    s.preview(setOpacity, 0.4);
    s.cancel();
    expect(s.current()).toBe(before);
    expect(s.canUndo()).toBe(false);
  });
  test("dispatch is refused during a drag", () => {
    const s = fresh();
    s.beginPreview();
    expect(s.dispatch(setMeta, { title: "no" }).ok).toBe(false);
    s.cancel();
  });
});

describe("patch listeners and dirty state", () => {
  test("a mirror kept by patches always equals the model", () => {
    const s = fresh();
    let mirror: Design = s.current();
    s.onPatches((patches: Patch[]) => {
      mirror = applyPatches(mirror, patches);
    });
    s.dispatch(setMeta, { title: "A" });
    s.beginPreview();
    s.preview(setOpacity, 0.5);
    s.preview(setOpacity, 0.2);
    expect(mirror).toEqual(s.current());
    s.cancel();
    expect(mirror).toEqual(s.current());
    s.beginPreview();
    s.preview(setOpacity, 0.7);
    s.commit();
    s.undo();
    s.undo();
    s.redo();
    expect(mirror).toEqual(s.current());
    s.reset(newDesign("New"));
    expect(mirror).toEqual(s.current());
  });
  test("dirty follows the saved point through undo and redo", () => {
    const s = fresh();
    flush();
    expect(s.dirty()).toBe(false);
    s.dispatch(setMeta, { title: "A" });
    flush();
    expect(s.dirty()).toBe(true);
    s.markSaved();
    flush();
    expect(s.dirty()).toBe(false);
    s.undo();
    flush();
    expect(s.dirty()).toBe(true);
    s.redo();
    flush();
    expect(s.dirty()).toBe(false);
  });
});

describe("variants [FILE-08]", () => {
  const north = (s: ReturnType<typeof fresh>, id: string) => s.current().variants[id]?.site.north;

  test("commands change only the variant being edited", () => {
    const s = fresh();
    const first = s.currentVariant();
    s.dispatch(duplicateVariant, { from: first, id: "two", name: "Two" });
    expect(s.current().variantOrder).toEqual([first, "two"]);
    expect(s.switchVariant("two")).toBe(true);
    s.dispatch(setSite, { north: 30 });
    expect(north(s, "two")).toBe(30);
    expect(north(s, first)).toBe(0);
    // Everything else is still the same.
    const { [first]: a, two: b } = s.current().variants;
    expect({ ...b, name: "", site: 0 }).toEqual({ ...a, name: "", site: 0 } as never);
  });

  test("switching isn't an undo step, and undo goes to the variant it changes", () => {
    const s = fresh();
    const first = s.currentVariant();
    s.dispatch(setSite, { north: 10 });
    s.dispatch(duplicateVariant, { from: first, id: "two", name: "Two" });
    s.switchVariant("two");
    s.dispatch(setSite, { north: 20 });
    s.switchVariant(first);
    flush();
    expect(s.history().labels.length).toBe(3);
    s.undo();
    expect(s.currentVariant()).toBe("two");
    expect(north(s, "two")).toBe(10);
    s.switchVariant(first);
    s.redo();
    flush();
    expect(s.variant()).toBe("two");
    expect(north(s, "two")).toBe(20);
  });

  test("deleting the variant being edited moves to another, and undo brings it back", () => {
    const s = fresh();
    const first = s.currentVariant();
    s.dispatch(addVariant, { id: "two", name: "Two" });
    s.switchVariant("two");
    s.dispatch(deleteVariant, { id: "two" });
    expect(s.currentVariant()).toBe(first);
    expect(s.dispatch(deleteVariant, { id: first }).ok).toBe(false);
    s.undo();
    expect(s.currentVariant()).toBe("two");
    s.undo();
    expect(s.currentVariant()).toBe(first);
    expect(s.switchVariant("two")).toBe(false);
  });

  test("cancelling a drag and renaming keep the variant", () => {
    const s = fresh();
    s.dispatch(addVariant, { id: "two", name: "Two" });
    s.switchVariant("two");
    s.beginPreview();
    s.preview(setSite, { north: 45 });
    s.cancel();
    expect(s.currentVariant()).toBe("two");
    expect(s.dispatch(renameVariant, { id: "two", name: " " }).ok).toBe(false);
    expect(s.dispatch(renameVariant, { id: "two", name: "Big kitchen" }).ok).toBe(true);
    expect(s.current().variants.two?.name).toBe("Big kitchen");
  });
});
