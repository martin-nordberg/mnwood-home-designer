// Copied from Emmenwood Designer, src/ui/dialogs/help.tsx at 9e81b76, and changed.
/** Help content: the shortcut and pen reference, and About. */

import { For } from "solid-js";
import { shortcutList } from "../../app/actions.ts";
import { APP_NAME, APP_VERSION } from "../../app/version.ts";
import { TOOLS } from "../../tools/index.ts";

/** Menus as the reference names them. */
const GROUP_TITLES: Record<string, string> = {
  view: "Views",
  edit: "Editing",
  level: "Levels",
  tool: "Tools",
  file: "Files",
};

/** What no command's shortcut says: keys inside tools and drags, and the pen. */
const EXTRA_ROWS: Record<string, [string, string][]> = {
  edit: [
    ["Esc", "Leave the tool, or clear the selection"],
    ["Enter / Esc in a field", "Commit / cancel the value"],
    ["Up / Down in a field", "One step; Shift for ten"],
  ],
};

/** What the plan's tools do with a key or a second click. */
const DRAWING: { title: string; rows: [string, string][] }[] = [
  {
    title: "Drawing walls and rooms",
    rows: [
      ["Type a number", "The length, in feet: 12, 12 6 or 12'6\""],
      ["Tab", "Next box: the angle, or the room's depth"],
      ["Enter, or click the first corner", "Finish the walls"],
      ["X", "Draw by the outside, center or inside; turn a regular shape"],
      ["Shift", "No snapping"],
    ],
  },
  {
    title: "Changing the plan",
    rows: [
      [
        "Drag a wall",
        "Its neighbors follow, and outer walls above and below; with Ctrl only that wall moves",
      ],
      ["Type while dragging", "Exactly how far, in inches"],
      ["X on a door or window", "Hinge side; Shift+X the way it swings"],
      ["R on a size rectangle or stairs", "A quarter turn; Shift+R the other way"],
      ["X on L- or U-shaped stairs", "Turn to the other side"],
      ["R on a chimney", "A quarter turn"],
      ["Roof: click an edge", "Its own pitch, overhang or gable; Delete takes its settings back"],
      ["The human figure: drag", "Stand them somewhere else, in an elevation or in 3-D"],
      ["X on a section", "Look the other way; R turns it, Delete takes it away"],
      ["Shift+click", "Add to the selection"],
      ["The eye beside a level", "Hide it in 3-D, to look into the one below"],
    ],
  },
  {
    title: "Outdoors",
    rows: [
      ["Click from place to place", "A path, a fence or a bed; Enter ends it"],
      ["Shift+Y", "The site plan, to move buildings and what's between them"],
      ["Drag a porch or deck", "It goes against the house; its roof and columns come along"],
    ],
  },
  {
    title: "Seeing how a home works",
    rows: [
      ["Routes: click two places", "How far it is, and where it gets tight"],
      ["Sightlines: click or drag", "What's in sight; Enter looks from the front door"],
      ["Click a room in the room graph", "Go to it"],
    ],
  },
  {
    title: "Walking",
    rows: [
      ["Click a place, or a door", "Go there, or through it"],
      ["Drag", "Look around"],
      ["W A S D, or the arrows", "Walk; Shift is faster. Left and right arrows turn"],
      ["Wheel", "A step forward or back"],
      ["Click the small plan", "Be there at once"],
      ["Esc", "Back to the view from before"],
    ],
  },
  {
    title: "Dimensions and notes",
    rows: [
      ["Click a dimension twice, or type", "A new size: the wall moves"],
      ["Drag a dimension or a room's label", "Put it somewhere else"],
      ["Delete on a dimension", "Hide it; the View menu brings all back"],
      ["Click a note twice, or F2", "Change its text"],
      ["Enter while measuring", "Keep it as a dimension"],
    ],
  },
  {
    title: "Placing a copy",
    rows: [
      ["Click", "Put it there; it lines up with what's near"],
      ["Enter", "Exactly where the original was, such as on another level"],
      ["X", "Mirror"],
      ["R", "A quarter turn"],
    ],
  },
];

const PEN_ROWS: [string, string][] = [
  ["Tip or left button", "Select, draw, drag"],
  ["Upper switch or middle button: drag", "Pan"],
  ["Ctrl + upper switch: drag", "Zoom (up = out, down = in)"],
  ["Upper switch while drawing", "Pan, or zoom with Ctrl, without lifting the tip"],
  ["Ctrl+Shift + upper switch: drag", "Perspective view: closer (up) or farther (down)"],
  ["Alt + upper switch: drag", "Orbit"],
  ["Wheel", "Zoom toward the cursor"],
  ["Lower switch or right button", "Context menu"],
  ["Lower switch: drag, flick toward a tool, release", "Pie menu of tools"],
  ["Shift while dragging", "No snapping"],
  [
    "Light pen pressure while dragging, zooming or changing distance",
    "Fine steps (turn on in Preferences)",
  ],
];

/** A tool that isn't in this version has no key to learn yet. */
const isReady = (keys: { group: string; id: string }) =>
  keys.group !== "tool" || keys.id.slice(5) in TOOLS;

/** The shortcut and pen reference: the keys from the commands, then the pen. */
export function referenceSections(): {
  title: string;
  rows: [string, string][];
  /** Long keys: the section takes the dialog's full width. */
  wide?: boolean;
}[] {
  const keyed = new Map<string, [string, string][]>();
  for (const r of shortcutList().filter(isReady)) {
    const rows = keyed.get(r.group) ?? [];
    rows.push([r.keys, r.label]);
    keyed.set(r.group, rows);
  }
  const sections = Object.entries(GROUP_TITLES).map(([group, title]) => ({
    title,
    rows: [...(keyed.get(group) ?? []), ...(EXTRA_ROWS[group] ?? [])],
  }));
  // A menu not named above still shows, under its own name.
  for (const [group, rows] of keyed)
    if (!(group in GROUP_TITLES)) sections.push({ title: group, rows });
  return [
    ...sections.filter((s) => s.rows.length),
    ...DRAWING,
    { title: "Pen and mouse", rows: PEN_ROWS, wide: true },
  ];
}

/**
 * The recommended ExpressKey maps, one for each hand position. Set them in Wacom
 * Center for the browser (or the installed app) as "Keystroke…" entries; a modifier key set to
 * "Modifier…" is held while the ExpressKey is held.
 */
export const EXPRESS_KEY_MAPS: { title: string; note: string; keys: [string, string][] }[] = [
  {
    title: "Keyboard beside the tablet",
    note: "Ctrl and Alt come from the keyboard; the keys give the commonest commands.",
    keys: [
      ["Ctrl+Z", "Undo"],
      ["Esc", "Leave the tool, clear the selection"],
      ["Page Up", "Level up"],
      ["Page Down", "Level down"],
    ],
  },
  {
    title: "Pen only",
    note: "Hold a modifier key with the upper switch to zoom or orbit; views come from the view cube.",
    keys: [
      ["Ctrl (modifier)", "Hold: upper switch zooms"],
      ["Alt (modifier)", "Hold: upper switch orbits"],
      ["Shift (modifier)", "Hold: no snapping; click adds to the selection"],
      ["Ctrl+Z", "Undo"],
    ],
  },
];

/** A card for the four ExpressKeys of an Intuos Medium, printable. */
export function ExpressKeyCard() {
  return (
    <div class="express-card">
      <For each={EXPRESS_KEY_MAPS}>
        {(m) => (
          <section>
            <h3>{m.title}</h3>
            <ol class="express-keys">
              <For each={m.keys}>
                {([key, what]) => (
                  <li>
                    <kbd>{key}</kbd>
                    <span>{what}</span>
                  </li>
                )}
              </For>
            </ol>
            <p class="express-note">{m.note}</p>
          </section>
        )}
      </For>
      <p class="express-note">
        Using perspective a lot? Set two keys to <kbd>[</kbd> and <kbd>]</kbd>: closer and farther
        in a perspective view.
      </p>
      <p class="express-note">
        In Wacom Center, add the browser (or the installed app) under Application settings, then set
        each ExpressKey to Keystroke… with the key above. The upper side switch is Middle Click and
        the lower one Right Click.
      </p>
    </div>
  );
}

export function ShortcutReference() {
  return (
    <div class="help-grid">
      <For each={referenceSections()}>
        {(s) => (
          <section class={{ wide: !!s.wide }}>
            <h3>{s.title}</h3>
            <table>
              <tbody>
                <For each={s.rows}>
                  {([keys, what]) => (
                    <tr>
                      <th scope="row">
                        <kbd>{keys}</kbd>
                      </th>
                      <td>{what}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </section>
        )}
      </For>
    </div>
  );
}

export function About() {
  return (
    <div class="about">
      <p>
        {APP_NAME} {APP_VERSION}
      </p>
      <p>
        Home design from floor plan to finished rooms. Your designs stay on this device: nothing is
        sent anywhere.
      </p>
    </div>
  );
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The card as a page of its own, printed from a new window: black on white, card-sized. */
export function printExpressKeyCard(): void {
  const maps = EXPRESS_KEY_MAPS.map(
    (m) =>
      `<section><h2>${esc(m.title)}</h2><ol>${m.keys
        .map(([k, w]) => `<li><b>${esc(k)}</b> ${esc(w)}</li>`)
        .join("")}</ol><p>${esc(m.note)}</p></section>`,
  ).join("");
  const w = window.open("", "_blank", "width=600,height=500");
  if (!w) return;
  w.document.write(
    `<!DOCTYPE html><title>ExpressKey card</title><style>
      body{font:11pt system-ui,sans-serif;color:#000;margin:1cm}
      section{border:1px solid #000;border-radius:6px;padding:.4cm .6cm;margin-bottom:.5cm;max-width:12cm}
      h1{font-size:13pt}h2{font-size:11pt;margin:0 0 .2cm}ol{margin:0;padding-left:1.2em}
      li{margin:.1cm 0}b{display:inline-block;min-width:4cm}p{font-size:9pt;margin:.2cm 0 0}
    </style><h1>${esc(APP_NAME)}: ExpressKeys, top to bottom</h1>${maps}`,
  );
  w.document.close();
  w.focus();
  w.print();
}
