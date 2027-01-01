/** What the active tool draws, beside the selector: the kind of wall and so on [WALL-01]. */

import { For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import type { Drawing, DrawKind } from "../../app/ui.ts";
import { APPLIANCES, CABINETS, SINKS } from "../../data/cabinets.ts";
import { GARDEN, type GardenChoice, STRIP_WIDTHS } from "../../data/garden.ts";
import {
  GRILLE_NAMES,
  HEAD_NAMES,
  stylesOf,
  takesGrille,
  takesHead,
} from "../../data/openingStyles.ts";
import { openingKind } from "../../data/openings.ts";
import { PLATFORMS } from "../../data/platforms.ts";
import { ROOF_STYLES } from "../../data/roofs.ts";
import { STAIR_NAMES } from "../../data/stairs.ts";
import type { Choice } from "../../derive/cabinetPlaces.ts";
import type { RoofStyle } from "../../geometry/roofs/roof.ts";
import { formatLength } from "../../model/format.ts";
import {
  APPLIANCE_TYPES,
  CABINET_KINDS,
  DOOR_TYPES,
  type DoorType,
  type FixtureKind,
  type Opening,
  type OpeningType,
  PLATFORM_KINDS,
  type PlatformKind,
  SINK_TYPES,
  STAIR_SHAPES,
  type StairShape,
  WALL_KINDS,
  WINDOW_TYPES,
  type WindowType,
} from "../../model/types.ts";
import { FixtureOptions } from "../properties/FixtureOptions.tsx";
import { WALL_NAMES } from "../properties/labels.ts";
import { SizeOptions } from "../properties/SizeOptions.tsx";

const KINDS: [DrawKind, string][] = [
  ["auto", "Automatic"],
  ...WALL_KINDS.map((k): [DrawKind, string] => [
    k,
    k === "interior" ? "Interior wall" : WALL_NAMES[k],
  ]),
];

export function ToolOptions() {
  const { ui } = useContext(SessionContext);
  return (
    <>
      <WallOptions />
      <Show when={ui.tool() === "door" || ui.tool() === "window" || ui.tool() === "opening"}>
        <OpeningOptions />
      </Show>
      <Show when={ui.tool() === "stairs"}>
        <StairOptions />
      </Show>
      <Show when={ui.tool() === "roof"}>
        <RoofOptions />
      </Show>
      <Show when={ui.tool() === "furniture"}>
        <FurnitureOptions />
      </Show>
      <Show when={ui.tool() === "fixture"}>
        <label class="place-pick tool-options">
          <span>Add</span>
          <select
            aria-label="Fixture"
            onChange={(e) => ui.setDrawing({ fixture: e.currentTarget.value as FixtureKind })}
          >
            <FixtureOptions chosen={ui.drawing().fixture} />
          </select>
        </label>
      </Show>
      <Show when={ui.tool() === "platform"}>
        <PlatformOptions />
      </Show>
      <Show when={ui.tool() === "garden"}>
        <GardenOptions />
      </Show>
      <Show when={ui.tool() === "cabinet"}>
        <CabinetOptions />
      </Show>
    </>
  );
}

/** The shape, and the way it turns [STAIR-01]. */
function StairOptions() {
  const { ui } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick">
        <span>Shape</span>
        <select
          aria-label="Shape"
          onChange={(e) =>
            ui.setDrawing({ stair: e.currentTarget.value as StairShape | "outdoor" })
          }
        >
          <For each={STAIR_SHAPES}>
            {(s) => (
              <option value={s} selected={s === ui.drawing().stair}>
                {STAIR_NAMES[s]}
              </option>
            )}
          </For>
          <option value="outdoor" selected={ui.drawing().stair === "outdoor"}>
            Outdoor steps
          </option>
        </select>
      </label>
      <Show when={ui.drawing().stair === "L" || ui.drawing().stair === "U"}>
        <label class="place-pick" data-tip="Looking up the stairs. X changes it too">
          <span>Turns</span>
          <select
            aria-label="Turns"
            onChange={(e) => ui.setDrawing({ turn: e.currentTarget.value as "left" | "right" })}
          >
            <option value="left" selected={ui.drawing().turn === "left"}>
              Left
            </option>
            <option value="right" selected={ui.drawing().turn === "right"}>
              Right
            </option>
          </select>
        </label>
      </Show>
    </div>
  );
}

type RoofPart = Drawing["roofPart"];
const ROOF_PARTS: [RoofPart, string][] = [
  ["roof", "Roof"],
  ["gable", "Gable dormer"],
  ["shed", "Shed dormer"],
  ["hip", "Hip dormer"],
  ["chimney", "Chimney"],
];

/** The style of the next roof [ROOF-01]. */
function RoofOptions() {
  const { ui } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick">
        <span>Add</span>
        <select
          aria-label="Add"
          onChange={(e) => ui.setDrawing({ roofPart: e.currentTarget.value as RoofPart })}
        >
          <For each={ROOF_PARTS}>
            {([value, name]) => (
              <option value={value} selected={value === ui.drawing().roofPart}>
                {name}
              </option>
            )}
          </For>
        </select>
      </label>
      <Show when={ui.drawing().roofPart === "roof"}>
        <label class="place-pick" data-tip="Every edge can be changed afterwards">
          <span>Style</span>
          <select
            aria-label="Style"
            onChange={(e) => ui.setDrawing({ roof: e.currentTarget.value as RoofStyle })}
          >
            <For each={Object.entries(ROOF_STYLES) as [RoofStyle, string][]}>
              {([value, name]) => (
                <option value={value} selected={value === ui.drawing().roof}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
    </div>
  );
}

/** Which of the common sizes [FIX-07]. */
function FurnitureOptions() {
  const { ui } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick" data-tip="Or drag a size of your own">
        <span>Size of</span>
        <select
          aria-label="Size of"
          onChange={(e) => ui.setDrawing({ size: e.currentTarget.value })}
        >
          <SizeOptions chosen={ui.drawing().size} />
        </select>
      </label>
    </div>
  );
}

const CABINET_CHOICES: [string, [Choice, string][]][] = [
  ["Cabinets", CABINET_KINDS.map((k) => [k, CABINETS[k].name])],
  [
    "Corner cabinets",
    [
      ["corner:susan", "Lazy Susan"],
      ["corner:angled", "Corner cabinet, front across"],
    ],
  ],
  ["Sinks", SINK_TYPES.map((s) => [`sink:${s}`, SINKS[s].name])],
  ["Appliances", APPLIANCE_TYPES.map((t) => [`appliance:${t}`, APPLIANCES[t].name])],
];

/** What's drawn, and its roof [SITE-07]. */
function PlatformOptions() {
  const { ui } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick">
        <span>Add</span>
        <select
          aria-label="Add"
          onChange={(e) => ui.setDrawing({ platform: e.currentTarget.value as PlatformKind })}
        >
          <For each={PLATFORM_KINDS}>
            {(k) => (
              <option value={k} selected={k === ui.drawing().platform}>
                {PLATFORMS[k].name}
              </option>
            )}
          </For>
        </select>
      </label>
      <Show when={ui.drawing().platform === "porch"}>
        <label class="place-pick">
          <span>Roof</span>
          <select
            aria-label="Roof"
            onChange={(e) =>
              ui.setDrawing({ porchRoof: e.currentTarget.value as Drawing["porchRoof"] })
            }
          >
            <For each={PORCH_ROOFS}>
              {([value, name]) => (
                <option value={value} selected={value === ui.drawing().porchRoof}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
    </div>
  );
}

const PORCH_ROOFS: [Drawing["porchRoof"], string][] = [
  ["hip", "Hip"],
  ["shed", "Shed"],
  ["gable", "Gable"],
  ["flat", "Flat"],
  ["none", "None"],
];

/** Paths, beds, fences and plants [SITE-04 to SITE-06]. */
function GardenOptions() {
  const { ui } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick">
        <span>Add</span>
        <select
          aria-label="Add"
          onChange={(e) => ui.setDrawing({ garden: e.currentTarget.value as GardenChoice })}
        >
          <For each={GARDEN}>
            {([group, list]) => (
              <optgroup label={group}>
                <For each={list}>
                  {([value, name]) => (
                    <option value={value} selected={value === ui.drawing().garden}>
                      {name}
                    </option>
                  )}
                </For>
              </optgroup>
            )}
          </For>
        </select>
      </label>
      <Show when={ui.drawing().garden.startsWith("strip:")}>
        <label class="place-pick">
          <span>Width</span>
          <select
            aria-label="Width"
            onChange={(e) => ui.setDrawing({ gardenWidth: Number(e.currentTarget.value) })}
          >
            <For each={STRIP_WIDTHS}>
              {(w) => (
                <option value={String(w)} selected={w === ui.drawing().gardenWidth}>
                  {formatLength(w, "feet")}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
    </div>
  );
}

/** Cabinets, or what goes among them [FIX-01, FIX-12]. */
function CabinetOptions() {
  const { ui, cabinets } = useContext(SessionContext);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <label class="place-pick">
        <span>Add</span>
        <select
          aria-label="Add"
          onChange={(e) => ui.setDrawing({ cabinet: e.currentTarget.value as Choice })}
        >
          <For each={CABINET_CHOICES}>
            {([group, list]) => (
              <optgroup label={group}>
                <For each={list}>
                  {([value, name]) => (
                    <option value={value} selected={value === ui.drawing().cabinet}>
                      {name}
                    </option>
                  )}
                </For>
              </optgroup>
            )}
          </For>
          <Show when={cabinets.list().length}>
            <optgroup label="My cabinets">
              <For each={cabinets.list()}>
                {(c) => (
                  <option value={`own:${c.id}`} selected={`own:${c.id}` === ui.drawing().cabinet}>
                    {c.name}
                  </option>
                )}
              </For>
            </optgroup>
          </Show>
        </select>
      </label>
      <Show when={cabinets.list().find((c) => `own:${c.id}` === ui.drawing().cabinet)}>
        {(c) => (
          <button
            type="button"
            class="side-button"
            data-tip={`Take “${c().name}” out of my cabinets`}
            aria-label={`Take ${c().name} out of my cabinets`}
            onClick={() => {
              const { id, kind } = c();
              ui.setDrawing({ cabinet: kind });
              cabinets.remove(id);
            }}
          >
            ×
          </button>
        )}
      </Show>
    </div>
  );
}

/** Which door or window, and how wide [OPEN-02 to OPEN-04]. */
function OpeningOptions() {
  const { ui, place } = useContext(SessionContext);
  const door = () => ui.tool() === "door";
  const type = (): OpeningType =>
    door() ? ui.drawing().door : ui.tool() === "window" ? ui.drawing().window : "cased";
  const types = () => (door() ? DOOR_TYPES : WINDOW_TYPES);
  const widths = () => {
    const { width } = ui.drawing();
    const list = openingKind(type()).widths;
    return width && !list.includes(width) ? [...list, width].sort((a, b) => a - b) : list;
  };
  /** The house has a style, which says what its windows are like [TRIM-03]. */
  const styled = () => {
    const { variant, buildingId } = place();
    return !!(buildingId && variant.buildings[buildingId]?.style);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="tool-options" role="group" aria-label="Tool options">
      <Show when={ui.tool() !== "opening"}>
        <label class="place-pick">
          <span>Type</span>
          <select
            aria-label="Type"
            onChange={(e) => {
              const v = e.currentTarget.value;
              ui.setDrawing({
                ...(door() ? { door: v as DoorType } : { window: v as WindowType }),
                width: undefined,
              });
            }}
          >
            <For each={types()}>
              {(t) => (
                <option value={t} selected={t === type()}>
                  {openingKind(t).name}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
      <label class="place-pick" data-tip="Or type a number while pointing at a wall">
        <span>Width</span>
        <select
          aria-label="Width"
          onChange={(e) => ui.setDrawing({ width: Number(e.currentTarget.value) || undefined })}
        >
          <option value="" selected={!ui.drawing().width}>
            Usual
          </option>
          <For each={widths()}>
            {(w) => (
              <option value={String(w)} selected={w === ui.drawing().width}>
                {formatLength(w, "inches")}
              </option>
            )}
          </For>
        </select>
      </label>
      <Show when={stylesOf(type())}>
        {(styles) => (
          <label class="place-pick">
            <span>Style</span>
            <select
              aria-label="Style"
              onChange={(e) =>
                ui.setDrawing({ style: (e.currentTarget.value || undefined) as Opening["style"] })
              }
            >
              <option value="" selected={!((ui.drawing().style ?? "") in styles())}>
                Usual
              </option>
              <For each={Object.entries(styles())}>
                {([value, name]) => (
                  <option value={value} selected={value === ui.drawing().style}>
                    {name}
                  </option>
                )}
              </For>
            </select>
          </label>
        )}
      </Show>
      <Show when={takesGrille(type())}>
        <label class="place-pick">
          <span>Grille</span>
          <select
            aria-label="Grille"
            onChange={(e) =>
              ui.setDrawing({ grille: (e.currentTarget.value || undefined) as Opening["grille"] })
            }
          >
            <option value="" selected={!ui.drawing().grille}>
              {styled() ? "As the style" : "None"}
            </option>
            <For each={Object.entries(GRILLE_NAMES)}>
              {([value, name]) => (
                <option value={value} selected={value === ui.drawing().grille}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
      <Show when={takesHead(type())}>
        <label class="place-pick">
          <span>Top</span>
          <select
            aria-label="Top"
            onChange={(e) =>
              ui.setDrawing({ head: (e.currentTarget.value || undefined) as Opening["head"] })
            }
          >
            <option value="" selected={!ui.drawing().head}>
              {styled() ? "As the style" : "Flat"}
            </option>
            <For each={Object.entries(HEAD_NAMES)}>
              {([value, name]) => (
                <option value={value} selected={value === ui.drawing().head}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
    </div>
  );
}

function WallOptions() {
  const { ui } = useContext(SessionContext);
  return (
    <Show when={ui.tool() === "wall" || ui.tool() === "room"}>
      {/* biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset */}
      <div class="tool-options" role="group" aria-label="Tool options">
        <Show when={ui.tool() === "room"}>
          <label class="place-pick" data-tip="A regular shape goes from its middle outward">
            <span>Shape</span>
            <select
              aria-label="Shape"
              onChange={(e) => ui.setDrawing({ sides: Number(e.currentTarget.value) as 4 | 6 | 8 })}
            >
              <For
                each={
                  [
                    [4, "Rectangle"],
                    [6, "6 equal sides"],
                    [8, "8 equal sides"],
                  ] as const
                }
              >
                {([sides, name]) => (
                  <option value={String(sides)} selected={sides === ui.drawing().sides}>
                    {name}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
        <label
          class="place-pick"
          data-tip="Automatic: exterior walls outdoors, interior ones inside"
        >
          <span>Draw</span>
          <select
            aria-label="Kind of wall"
            onChange={(e) => ui.setDrawing({ kind: e.currentTarget.value as DrawKind })}
          >
            <For each={KINDS}>
              {([kind, name]) => (
                <option value={kind} selected={kind === ui.drawing().kind}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
        <label class="place-pick" data-tip="Which part of the wall you draw (X)">
          <span>By its</span>
          <select
            aria-label="Drawn by"
            onChange={(e) => ui.setDrawing({ line: e.currentTarget.value as Drawing["line"] })}
          >
            <For
              each={
                [
                  ["auto", "Usual side"],
                  ["face", "Outside face"],
                  ["inside", "Inside face"],
                  ["center", "Center"],
                ] as const
              }
            >
              {([line, name]) => (
                <option value={line} selected={line === ui.drawing().line}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </div>
    </Show>
  );
}
