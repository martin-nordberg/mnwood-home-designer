/** Choosing what to print or to save as pictures, with a preview [OUT-01, OUT-06]. */

import { createMemo, createSignal, For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import { headroom } from "../../derive/headroom.ts";
import { chimneysOn, roofsAt } from "../../derive/roofs.ts";
import { levelStairs } from "../../derive/stairs.ts";
import type { Building, Level } from "../../model/types.ts";
import { fileName, savePictures } from "../../persistence/savePicture.ts";
import { PlanPage } from "../../plan/page.tsx";
import { PAPERS, type PaperId, paper, SCALES } from "../../plan/paper.ts";
import { svgPicture } from "../../plan/picture.tsx";
import { printPages } from "../../plan/print.tsx";
import { layoutSheet, type PlanSheet, type ScaleChoice, scaleName } from "../../plan/sheet.ts";

interface Drawing {
  key: string;
  building: Building;
  level: Level;
}
interface Choices {
  paper: PaperId;
  scale: ScaleChoice;
  dims: boolean;
  furniture: boolean;
  dpi: 150 | 300;
}

/** What was chosen last, until the window closes. */
let last: Choices = { paper: "letter", scale: "standard", dims: true, furniture: true, dpi: 300 };

export async function openPrint(session: Session): Promise<void> {
  const { place, store, ui, dialogs } = session;
  const { variant, buildingId } = place();
  const { meta, settings } = store.current();
  const drawings: Drawing[] = variant.buildingOrder.flatMap((id) => {
    const building = variant.buildings[id];
    return building
      ? building.levelOrder.flatMap((l) => {
          const level = building.levels[l];
          return level ? [{ key: `${id}/${l}`, building, level }] : [];
        })
      : [];
  });
  const drawn = (d: Drawing) =>
    Object.keys(d.level.walls).length + Object.keys(d.level.notes).length > 0;
  const mine = drawings.filter((d) => d.key.startsWith(`${buildingId}/`) && drawn(d));
  const [ticked, setTicked] = createSignal<ReadonlySet<string>>(new Set(mine.map((d) => d.key)), {
    ownedWrite: true,
  });
  const [choices, setChoices] = createSignal<Choices>(last, { ownedWrite: true });
  const date = new Date().toLocaleDateString("en-US", { dateStyle: "long" });
  const sheet = (d: Drawing, c: Choices): PlanSheet => ({
    title: meta.title,
    subtitle: `${d.building.name}, ${d.level.name.toLowerCase()}`,
    level: d.level,
    ...levelStairs(d.building, d.key.split("/")[1] as string),
    roofs: roofsAt(d.building, d.key.split("/")[1] as string),
    headroom: headroom(d.building, d.key.split("/")[1] as string),
    chimneys: chimneysOn(d.building, d.key.split("/")[1] as string),
    north: variant.site.north - d.building.place.angle,
    paper: paper(c.paper).size,
    scale: c.scale,
    dims: c.dims,
    full: settings.fullDims,
    furniture: c.furniture,
    date,
  });
  const chosen = () => drawings.filter((d) => ticked().has(d.key));
  const change = (c: Partial<Choices>) =>
    setChoices((old) => {
      last = { ...old, ...c };
      return last;
    });
  const answer = await dialogs.ask({
    title: "Print",
    wide: true,
    body: () => (
      <PrintForm
        drawings={drawings}
        ticked={ticked()}
        onTick={(key) =>
          setTicked((old) => {
            const next = new Set(old);
            if (!next.delete(key)) next.add(key);
            return next;
          })
        }
        choices={choices()}
        onChange={change}
        sheet={(d) => sheet(d, choices())}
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
  const pages = chosen().map((d) => {
    const s = sheet(d, choices());
    const layout = layoutSheet(s);
    return {
      name: `${s.title} - ${s.subtitle}`,
      size: layout.size,
      body: () => <PlanPage sheet={s} layout={layout} />,
    };
  });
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
}) {
  const [at, setAt] = createSignal(0);
  const chosen = () => props.drawings.filter((d) => props.ticked.has(d.key));
  const shown = createMemo(() => {
    const list = chosen();
    const d = list[Math.min(at(), list.length - 1)];
    if (!d) return undefined;
    const sheet = props.sheet(d);
    return { sheet, layout: layoutSheet(sheet) };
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
              {`${d.building.name}, ${d.level.name.toLowerCase()}`}
            </label>
          )}
        </For>
        <h3>Page</h3>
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
        <Show when={shown()} fallback={<p class="prop-empty">Tick a drawing to see its page.</p>}>
          {(s) => (
            <>
              <div class={["print-page", { upright: s().layout.size[0] < s().layout.size[1] }]}>
                <PlanPage sheet={s().sheet} layout={s().layout} preview />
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
