/** Choosing what to print or to save as pictures, with a preview [OUT-01, OUT-06]. */

import { createMemo, createSignal, For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import { wallNow } from "../../app/wallView.ts";
import type { Side } from "../../derive/dimensions.ts";
import { groundLine } from "../../derive/ground.ts";
import { headroom } from "../../derive/headroom.ts";
import { platformsOn } from "../../derive/platforms.ts";
import { chimneysOn, roofsAt } from "../../derive/roofs.ts";
import { levelStairs } from "../../derive/stairs.ts";
import { furnished, refOf, type WallRef, wallViews } from "../../derive/wallViews.ts";
import type { Building, Level } from "../../model/types.ts";
import { ELEVATIONS, elevationPrims } from "../../outputs/elevation.ts";
import type { Lines } from "../../outputs/hiddenLines.ts";
import { onWhite, pageFacts } from "../../outputs/presentation.ts";
import { wallPrims } from "../../outputs/wallElevation.ts";
import { fileName, savePictures } from "../../persistence/savePicture.ts";
import { PlanPage } from "../../plan/page.tsx";
import { PAPERS, type PaperId, paper, SCALES } from "../../plan/paper.ts";
import { svgPicture } from "../../plan/picture.tsx";
import { layoutPresentation, type PageRow, type Presentation } from "../../plan/presentation.ts";
import { PresentationPage } from "../../plan/presentationPage.tsx";
import { printPages } from "../../plan/print.tsx";
import {
  drawSheet,
  layoutSheet,
  type PlanSheet,
  type ScaleChoice,
  scaleName,
} from "../../plan/sheet.ts";
import { sitePrims } from "../../plan/sitePlan.ts";
import type { FaceWall } from "../../tools/wallItems.ts";

interface Drawing {
  key: string;
  building: Building;
  /** One of these. */
  level?: Level;
  side?: Side;
  wall?: FaceWall;
  /** Or the whole site [SITE-06]. */
  site?: true;
}
const named = (d: Drawing) =>
  d.site
    ? "Site plan"
    : `${d.building.name}, ${d.level?.name.toLowerCase() ?? d.wall?.view.name.toLowerCase() ?? `${d.side} elevation`}`;
const SITE = "site";
/** What sketches are drawn on; the same as in `render/strokes.ts`, which comes with Three.js. */
const PAPER = "#f5f0e4";
type PagePicture = NonNullable<Presentation["picture"]>;
const wallKey = (w: WallRef) =>
  `${w.building}/${w.level}/${w.room}/${w.at.map(Math.round)}/${w.look}`;
interface Choices {
  paper: PaperId;
  scale: ScaleChoice;
  dims: boolean;
  furniture: boolean;
  dpi: 150 | 300;
  /** All drawings on one page [OUT-05]. */
  together: boolean;
  /** On that page: how the house looks from outdoors. */
  picture: Pose;
}
const POSES = {
  "sketch/eye": "Sketch from the street",
  "sketch/bird": "Sketch from the air",
  "shaded/eye": "In the sun, from the street",
  "shaded/bird": "In the sun, from the air",
  none: "None",
} as const;
type Pose = keyof typeof POSES;
/** What one thinks of as the front. */
const rowOf = (d: Drawing): PageRow =>
  d.side === "front" ? "front" : d.side ? "side" : d.wall ? "wall" : "plan";

/** What was chosen last, until the window closes. */
let last: Choices = {
  paper: "letter",
  scale: "standard",
  dims: true,
  furniture: true,
  dpi: 300,
  together: false,
  picture: "sketch/eye",
};

export async function openPrint(session: Session): Promise<void> {
  const { place, store, ui, dialogs } = session;
  const { variant, buildingId, site } = place();
  const { meta, settings } = store.current();
  const drawn = ({ level }: Drawing) =>
    !!level && Object.keys(level.walls).length + Object.keys(level.notes).length > 0;
  const now = wallNow(variant, ui.wall());
  const seen = now && wallKey(refOf(now.ref.building, now.ref.level, now.view));
  const drawings: Drawing[] = variant.buildingOrder.flatMap((id) => {
    const building = variant.buildings[id];
    if (!building) return [];
    const plans = building.levelOrder.flatMap((l): Drawing[] => {
      const level = building.levels[l];
      return level ? [{ key: `${id}/${l}`, building, level }] : [];
    });
    const sides = ELEVATIONS.map((side): Drawing => ({ key: `${id}/@${side}`, building, side }));
    // Walls with cabinets and the like, and the one that's on screen.
    const walls = building.levelOrder.flatMap((l): Drawing[] => {
      const level = building.levels[l];
      if (!level) return [];
      return wallViews(level).flatMap((view): Drawing[] => {
        const ref = refOf(id, l, view);
        const key = wallKey(ref);
        if (!furnished(level, view) && key !== seen) return [];
        const wall = wallNow(variant, ref);
        return wall ? [{ key, building, wall }] : [];
      });
    });
    return [
      ...plans,
      ...(session.drawElevation && plans.some(drawn) ? sides : []),
      ...(session.drawWall ? walls : []),
    ];
  });
  const main = variant.buildings[variant.buildingOrder[0] ?? ""];
  if (main) drawings.push({ key: SITE, building: main, site: true });
  const mine = drawings.filter((d) => d.key.startsWith(`${buildingId}/`) && drawn(d));
  const [ticked, setTicked] = createSignal<ReadonlySet<string>>(
    new Set([...mine.map((d) => d.key), ...(seen ? [seen] : []), ...(site ? [SITE] : [])]),
    {
      ownedWrite: true,
    },
  );
  const [choices, setChoices] = createSignal<Choices>(last, { ownedWrite: true });
  const date = new Date().toLocaleDateString("en-US", { dateStyle: "long" });
  /** The lines of the elevations that were asked for, as they come. */
  const [lines, setLines] = createSignal<ReadonlyMap<string, Lines>>(new Map(), {
    ownedWrite: true,
  });
  const asked = new Map<string, Promise<Lines>>();
  const wanted = (d: Drawing): Promise<Lines> => {
    const old = asked.get(d.key);
    if (old) return old;
    const id = d.key.split("/")[0] as string;
    const made = d.wall
      ? (session.drawWall as NonNullable<typeof session.drawWall>)(d.wall.ref)
      : (session.drawElevation as NonNullable<typeof session.drawElevation>)(id, d.side as Side);
    asked.set(d.key, made);
    made.then(
      (l) => setLines((m) => new Map(m).set(d.key, l)),
      (e) => ui.notify(`The elevation couldn't be drawn: ${(e as Error).message}`, "error"),
    );
    return made;
  };
  const sheet = (d: Drawing, c: Choices, drawn = lines().get(d.key)): PlanSheet => {
    const page = {
      title: meta.title,
      subtitle: named(d),
      paper: paper(c.paper).size,
      scale: c.scale,
      dims: c.dims,
      full: settings.fullDims,
      furniture: c.furniture,
      date,
    };
    const { level, side } = d;
    if (d.site) return { ...page, draw: () => sitePrims(variant), north: variant.site.north };
    if (!level)
      return {
        ...page,
        draw: (text) =>
          drawn && d.wall
            ? wallPrims(d.wall, drawn, { text, dims: c.dims })
            : drawn
              ? elevationPrims(d.building, side as Side, drawn, {
                  text,
                  dims: c.dims,
                  ground: groundLine(variant, d.building, side as Side),
                })
              : [],
      };
    const id = d.key.split("/")[1] as string;
    return {
      ...page,
      level,
      ...levelStairs(d.building, id),
      roofs: roofsAt(d.building, id),
      headroom: headroom(d.building, id),
      privacy: ui.privacyTints(),
      suites: ui.suiteTints() ? variant.suites : undefined,
      chimneys: chimneysOn(d.building, id),
      platforms: platformsOn(d.building, id),
      north: variant.site.north - d.building.place.angle,
    };
  };
  const chosen = () => drawings.filter((d) => ticked().has(d.key));
  const change = (c: Partial<Choices>) =>
    setChoices((old) => {
      last = { ...old, ...c };
      return last;
    });
  for (const d of drawings) if (d.key === seen) void wanted(d);
  // ---- All on one page
  const subject = buildingId ?? variant.buildingOrder[0];
  const [pictures, setPictures] = createSignal<ReadonlyMap<Pose, PagePicture>>(new Map(), {
    ownedWrite: true,
  });
  const posed = new Map<Pose, Promise<PagePicture | undefined>>();
  const pose = (p: Pose): Promise<PagePicture | undefined> => {
    const [look, from] = p.split("/") as ["sketch" | "shaded", "eye" | "bird"];
    const old = posed.get(p);
    if (old || p === "none" || !subject) return old ?? Promise.resolve(undefined);
    const made = (async () => {
      const canvas = await session.drawPicture?.(subject, from, look);
      if (!canvas) return undefined;
      const href = look === "sketch" ? onWhite(canvas, PAPER) : canvas.toDataURL("image/jpeg", 0.9);
      const picture = { href, aspect: canvas.width / canvas.height };
      setPictures((m) => new Map(m).set(p, picture));
      return picture;
    })();
    posed.set(p, made);
    return made;
  };
  const together = (
    c: Choices,
    ready: ReadonlyMap<string, Lines>,
    picture = pictures().get(c.picture),
  ): Presentation => ({
    title: meta.title,
    notes: meta.notes.split("\n")[0] ?? "",
    facts: subject && variant.buildings[subject] ? pageFacts(variant.buildings[subject]) : [],
    picture,
    paper: paper(c.paper).size,
    scale: c.scale,
    date,
    drawings: chosen().map((d) => {
      const s = sheet(d, c, ready.get(d.key));
      const several = new Set(chosen().map((x) => x.building)).size > 1;
      const name = d.level?.name ?? d.wall?.view.name ?? (d.site ? "Site" : `${d.side} elevation`);
      return {
        title: several && !d.site ? `${d.building.name}: ${name}` : name,
        row: rowOf(d),
        draw: (text) => drawSheet(s, text),
      };
    }),
  });
  const answer = await dialogs.ask({
    title: "Print",
    wide: true,
    body: () => (
      <PrintForm
        drawings={drawings}
        ticked={ticked()}
        onTick={(key) => {
          const d = drawings.find((x) => x.key === key);
          if (d && !d.level && !d.site) void wanted(d);
          setTicked((old) => {
            const next = new Set(old);
            if (!next.delete(key)) next.add(key);
            return next;
          });
        }}
        ready={(d) => !!d.level || !!d.site || lines().has(d.key)}
        choices={choices()}
        onChange={(c) => {
          change(c);
          const { together, picture } = { ...choices(), ...c };
          if (together) void pose(picture);
          // Everything about the house, the first time.
          if (c.together && chosen().every((d) => d.level))
            for (const d of drawings)
              if (d.side && d.key.startsWith(`${subject}/`)) {
                void wanted(d);
                setTicked((old) => new Set(old).add(d.key));
              }
        }}
        sheet={(d) => sheet(d, choices())}
        together={() => together(choices(), lines())}
        posing={() => choices().picture !== "none" && !pictures().has(choices().picture)}
      />
    ),
    buttons: [
      { label: "Print…", value: "print", primary: true },
      { label: "Save as PNG…", value: "png" },
      { label: "Cancel", value: "cancel" },
    ],
    dismissValue: "cancel",
  });
  if (answer === "cancel") return;
  const list = chosen();
  let ready: (Lines | undefined)[];
  try {
    ready = await Promise.all(list.map((d) => (d.level || d.site ? undefined : wanted(d))));
  } catch {
    return; // said already
  }
  const one = async () => {
    const c = choices();
    const drawn = new Map(list.flatMap((d, i) => (ready[i] ? [[d.key, ready[i] as Lines]] : [])));
    const page = together(c, drawn, await pose(c.picture));
    const layout = layoutPresentation(page);
    return [
      {
        name: meta.title,
        size: layout.size,
        body: () => <PresentationPage page={page} layout={layout} />,
      },
    ];
  };
  const each = () =>
    list.map((d, i) => {
      const s = sheet(d, choices(), ready[i]);
      const layout = layoutSheet(s);
      return {
        name: `${s.title} - ${s.subtitle}`,
        size: layout.size,
        body: () => <PlanPage sheet={s} layout={layout} />,
      };
    });
  const pages = choices().together && list.length ? await one() : each();
  if (!pages.length) return ui.notify("Tick at least one drawing to print.");
  if (answer === "print") {
    // The browser suggests the page's title as the PDF's name.
    const title = document.title;
    document.title = fileName(meta.title);
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    return printPages(pages);
  }
  const { dpi } = choices();
  try {
    const saved = await savePictures(
      pages.map((p) => ({
        name: p.name,
        // In CSS pixels, so that lines come out as wide as in print.
        make: () => svgPicture(p.body, [p.size[0] * 96, p.size[1] * 96], p.size[0] * dpi),
      })),
    );
    if (saved > 1) ui.notify(`${saved} pictures are in your downloads folder.`);
  } catch (e) {
    ui.notify(`The picture couldn't be saved: ${(e as Error).message}`, "error");
  }
}

function PrintForm(props: {
  drawings: readonly Drawing[];
  ticked: ReadonlySet<string>;
  onTick: (key: string) => void;
  choices: Choices;
  onChange: (c: Partial<Choices>) => void;
  sheet: (d: Drawing) => PlanSheet;
  /** An elevation takes a moment. */
  ready: (d: Drawing) => boolean;
  /** All of them on one page. */
  together: () => Presentation;
  posing: () => boolean;
}) {
  const [at, setAt] = createSignal(0);
  const chosen = () => props.drawings.filter((d) => props.ticked.has(d.key));
  const shown = createMemo(() => {
    const list = chosen();
    const d = list[Math.min(at(), list.length - 1)];
    if (!d) return undefined;
    const sheet = props.sheet(d);
    return { sheet, layout: layoutSheet(sheet), ready: props.ready(d) };
  });
  const sheet = createMemo(() => {
    if (!props.choices.together || !chosen().length) return undefined;
    const page = props.together();
    return {
      page,
      layout: layoutPresentation(page),
      ready: !props.posing() && chosen().every(props.ready),
    };
  });
  const index = () => Math.min(at(), chosen().length - 1);
  return (
    <div class="print-form">
      <div class="print-choices">
        <h3>Drawings</h3>
        <For each={props.drawings}>
          {(d) => (
            <label class="prop-check">
              <input
                type="checkbox"
                checked={props.ticked.has(d.key)}
                onChange={() => props.onTick(d.key)}
              />
              {named(d)}
            </label>
          )}
        </For>
        <h3>Page</h3>
        <label class="pref-row">
          <span>Drawings</span>
          <select
            class="prop-select"
            aria-label="Drawings on a page"
            onChange={(e) =>
              // Standard scales are far apart, and a page with everything on it should be full.
              props.onChange(
                e.currentTarget.value === "one"
                  ? { together: true, scale: "fill" }
                  : { together: false, scale: "standard" },
              )
            }
          >
            <option value="each" selected={!props.choices.together}>
              One on each page
            </option>
            <option value="one" selected={props.choices.together}>
              All on one page
            </option>
          </select>
        </label>
        <Show when={props.choices.together}>
          <label class="pref-row">
            <span>Picture</span>
            <select
              class="prop-select"
              aria-label="Picture"
              onChange={(e) => props.onChange({ picture: e.currentTarget.value as Pose })}
            >
              <For each={Object.entries(POSES)}>
                {([id, name]) => (
                  <option value={id} selected={id === props.choices.picture}>
                    {name}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
        <label class="pref-row">
          <span>Paper</span>
          <select
            class="prop-select"
            aria-label="Paper"
            onChange={(e) => props.onChange({ paper: e.currentTarget.value as PaperId })}
          >
            <For each={PAPERS}>
              {(p) => (
                <option value={p.id} selected={p.id === props.choices.paper}>
                  {p.name}
                </option>
              )}
            </For>
          </select>
        </label>
        <label class="pref-row">
          <span>Scale</span>
          <select
            class="prop-select"
            aria-label="Scale"
            onChange={(e) => {
              const v = e.currentTarget.value;
              props.onChange({
                scale: v === "standard" || v === "fill" ? v : (Number(v) as ScaleChoice),
              });
            }}
          >
            <option value="standard" selected={props.choices.scale === "standard"}>
              Largest that fits
            </option>
            <For each={SCALES}>
              {(k) => (
                <option value={String(k)} selected={props.choices.scale === k}>
                  {scaleName(k)}
                </option>
              )}
            </For>
            <option value="fill" selected={props.choices.scale === "fill"}>
              Fill the page
            </option>
          </select>
        </label>
        <h3>Show</h3>
        <label class="prop-check">
          <input
            type="checkbox"
            checked={props.choices.dims}
            onChange={(e) => props.onChange({ dims: e.currentTarget.checked })}
          />
          Dimensions
        </label>
        <label class="prop-check">
          <input
            type="checkbox"
            checked={props.choices.furniture}
            onChange={(e) => props.onChange({ furniture: e.currentTarget.checked })}
          />
          Size rectangles
        </label>
        <label class="pref-row">
          <span>PNG detail</span>
          <select
            class="prop-select"
            aria-label="PNG detail"
            onChange={(e) => props.onChange({ dpi: Number(e.currentTarget.value) as 150 | 300 })}
          >
            <For each={[150, 300] as const}>
              {(n) => (
                <option value={String(n)} selected={n === props.choices.dpi}>
                  {`${n} dots per inch`}
                </option>
              )}
            </For>
          </select>
        </label>
      </div>
      <div class="print-preview">
        <Show when={sheet()}>
          {(s) => (
            <>
              <div class={["print-page", { upright: s().layout.size[0] < s().layout.size[1] }]}>
                <PresentationPage page={s().page} layout={s().layout} preview />
                <Show when={!s().ready}>
                  <p class="print-wait">Drawing…</p>
                </Show>
              </div>
              <p class="print-note" role="status">
                {s().layout.standard === undefined
                  ? "Not at a standard scale"
                  : scaleName(s().layout.standard as number)}
                <Show when={!s().layout.fits}>
                  <strong>{" · It’s too much for this page. Use larger paper or fill it."}</strong>
                </Show>
              </p>
            </>
          )}
        </Show>
        <Show
          when={!props.choices.together && shown()}
          fallback={
            <Show when={!chosen().length}>
              <p class="prop-empty">Tick a drawing to see its page.</p>
            </Show>
          }
        >
          {(s) => (
            <>
              <div class={["print-page", { upright: s().layout.size[0] < s().layout.size[1] }]}>
                <PlanPage sheet={s().sheet} layout={s().layout} preview />
                <Show when={!s().ready}>
                  <p class="print-wait">Drawing…</p>
                </Show>
              </div>
              <p class="print-note" role="status">
                <Show when={chosen().length > 1}>
                  <button type="button" disabled={index() === 0} onClick={() => setAt(index() - 1)}>
                    ‹
                  </button>
                  {` Page ${index() + 1} of ${chosen().length} `}
                  <button
                    type="button"
                    disabled={index() >= chosen().length - 1}
                    onClick={() => setAt(index() + 1)}
                  >
                    ›
                  </button>
                  {" · "}
                </Show>
                {s().layout.standard === undefined
                  ? "Not at a standard scale"
                  : scaleName(s().layout.standard as number)}
                <Show when={!s().layout.fits}>
                  <strong>
                    {` · Parts are cut off at this scale. ${
                      s().layout.largest === undefined
                        ? "Use larger paper or fill the page."
                        : `The largest that fits is ${scaleName(s().layout.largest as number)}.`
                    }`}
                  </strong>
                </Show>
              </p>
            </>
          )}
        </Show>
        <p class="print-note">
          In the print dialog, keep the scale at 100% (“Default”). “Save as PDF” there makes a PDF.
        </p>
      </div>
    </div>
  );
}
