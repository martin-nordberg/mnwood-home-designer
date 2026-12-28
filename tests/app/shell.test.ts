import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { createActions, freeName, levelName, shortcutMatches } from "../../src/app/actions.ts";
import { createPrefsStore, mergePrefs } from "../../src/app/prefs.ts";
import { createSession } from "../../src/app/session.ts";
import { resolveTheme } from "../../src/app/theme.ts";
import { MENUS } from "../../src/ui/menubar/menus.ts";

const start = () => {
  const session = createSession(createPrefsStore(mergePrefs(undefined), false));
  const actions = createActions(session);
  const run = (id: string) => {
    actions.get(id).run();
    flush();
  };
  return { session, actions, run, place: () => session.place() };
};
const press = (key: string, mods: Partial<KeyboardEvent> = {}) =>
  ({
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  }) as KeyboardEvent;

describe("actions", () => {
  test("every menu entry is an action, and no two actions share a key", () => {
    const { actions } = start();
    for (const m of MENUS)
      for (const id of m.items)
        if (id !== "-" && !id.startsWith("#")) expect(actions.get(id).label).toBeTruthy();
    const keys = actions.all().flatMap((a) => (a.shortcut ? [a.shortcut] : []));
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("shortcuts match exactly their modifiers", () => {
    expect(shortcutMatches("Ctrl+Z", press("z", { ctrlKey: true }))).toBe(true);
    expect(shortcutMatches("Ctrl+Z", press("z", { metaKey: true }))).toBe(true);
    expect(shortcutMatches("Ctrl+Z", press("Z", { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(shortcutMatches("Z", press("z", { altKey: true }))).toBe(false);
  });

  test("tools without an implementation are disabled, and their keys do nothing", () => {
    const { actions, session } = start();
    expect(actions.get("tool.wall").enabled()).toBe(false);
    expect(actions.handleKey(press("w"))).toBe(false);
    expect(session.ui.tool()).toBe("select");
  });
});

describe("levels and buildings", () => {
  test("adding levels edits the new one, and Page Up / Page Down move between them", () => {
    const { run, place, actions } = start();
    run("level.addAbove");
    expect(place().level?.name).toBe("Second floor");
    run("level.addBelow");
    expect(place().level?.name).toBe("Basement");
    expect(actions.get("level.down").enabled()).toBe(false);
    actions.handleKey(press("PageUp"));
    flush();
    expect(place().level?.name).toBe("First floor");
    actions.handleKey(press("PageUp"));
    flush();
    expect(place().level?.name).toBe("Second floor");
    expect(actions.get("level.up").enabled()).toBe(false);
  });

  test("deleting what's being edited falls back to something that exists", () => {
    const { run, place, session } = start();
    run("building.garage");
    expect(place().building?.name).toBe("Garage");
    run("edit.delete");
    expect(place().building?.name).toBe("House");
    expect(session.selection.items()).toEqual([]);
    run("edit.undo");
    expect(place().building?.name).toBe("Garage");
    // Without any building there's still a place to be.
    for (const id of place().variant.buildingOrder) {
      session.selection.set([{ kind: "building", building: id }]);
      flush();
      run("edit.delete");
    }
    expect(place().building).toBeUndefined();
    expect(session.place().variant.buildingOrder).toEqual([]);
  });

  test("the last level can't be deleted, and says why", () => {
    const { run, place, session } = start();
    const { buildingId, levelId } = place();
    session.selection.set([
      { kind: "level", building: buildingId as string, level: levelId as string },
    ]);
    flush();
    run("edit.delete");
    expect(place().level).toBeDefined();
    expect(session.ui.notices()[0]?.text).toContain("at least one level");
  });

  test("names don't repeat", () => {
    const { place } = start();
    expect(freeName("Shed", ["Shed", "Shed 2"])).toBe("Shed 3");
    const b = place().building;
    if (!b) throw new Error("no building");
    expect(levelName(b, "top")).toBe("Second floor");
  });
});

describe("variants", () => {
  test("duplicating switches to the copy, on the same level", () => {
    const { run, place } = start();
    run("level.addAbove");
    run("variant.duplicate");
    expect(place().variant.name).toBe("Variant 1 copy");
    expect(place().level?.name).toBe("Second floor");
    run("variant.delete");
    expect(place().variant.name).toBe("Variant 1");
  });
});

describe("preferences", () => {
  test("missing values are filled in", () => {
    const p = mergePrefs({ theme: "light", layout: { left: 300 } });
    expect(p.theme).toBe("light");
    expect(p.layout.left).toBe(300);
    expect(p.layout.viewports).toBe("single"); // one large plan [UI-08]
  });

  test("the theme follows the computer only when asked to", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
  });
});
