/** Properties of what stands in the plan: rooms and walls [UI-06, WALL-11]. */

import { createEffect, createSignal, For, Show, useContext } from "solid-js";
import { renameItem } from "../../app/actions.ts";
import { type SelItem, selKey } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { updateNote } from "../../commands/annotate.ts";
import { setCabinetStyle } from "../../commands/cabinets.ts";
import { changeDim } from "../../commands/dims.ts";
import { updateItem } from "../../commands/items.ts";
import { type RoomSide, resizeRoom, setWallLength } from "../../commands/moveWall.ts";
import { flipOpening, type OpeningChange, updateOpening } from "../../commands/openings.ts";
import { type RoomChange, updateRoom } from "../../commands/roomEdits.ts";
import { setDim } from "../../commands/setDim.ts";
import { assignSuite, setPrivacy } from "../../commands/suites.ts";
import { updateTracing } from "../../commands/tracing.ts";
import { deleteItems, updateWall, wallEnds } from "../../commands/walls.ts";
import { USUAL_STYLE } from "../../data/cabinets.ts";
import { WALL_DEFAULTS } from "../../data/defaults.ts";
import {
  GRILLE_NAMES,
  HEAD_NAMES,
  SIDELIGHT_NAMES,
  stylesOf,
  takesGrille,
  takesHead,
  takesLights,
} from "../../data/openingStyles.ts";
import { BAY, BAY_ANGLES, HEIGHTS, isDoor, isWindow, openingKind } from "../../data/openings.ts";
import { SHUTTER_NAMES, SURROUND_NAMES } from "../../data/outside.ts";
import { PRIVACY, PRIVACY_NAMES, ROOM_NAMES, SUGGESTED_NAMES } from "../../data/rooms.ts";
import { COLOR_NAMES, sizePreset } from "../../data/sizes.ts";
import { besideLevel } from "../../derive/beside.ts";
import { levelDims } from "../../derive/dimensions.ts";
import { roomFloor } from "../../derive/floorArea.ts";
import { headroom } from "../../derive/headroom.ts";
import { inArea, levelGraph, roomAreas, wallThickness } from "../../derive/levelGraph.ts";
import { outward } from "../../derive/openings.ts";
import { roomSides } from "../../derive/roomSides.ts";
import { suiteOf } from "../../derive/suites.ts";
import { kitchenTriangle } from "../../derive/triangle.ts";
import { formatAbout, formatArea } from "../../model/format.ts";
import {
  DOOR_TYPES,
  ITEM_COLORS,
  type Item,
  type Level,
  type Opening,
  type OpeningType,
  PRIVACIES,
  type Privacy,
  ROOM_USES,
  type SizeItem,
  type TracingImage,
  WALL_KINDS,
  WINDOW_TYPES,
} from "../../model/types.ts";
import { labelKey, manualLine } from "../../plan/labels.ts";
import { FLIPS } from "../../tools/openingDrag.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { CabinetProperties } from "./CabinetProperties.tsx";
import { CabinetStyleFields } from "./CabinetStyleFields.tsx";
import { RoomColors, WallSides } from "./FinishField.tsx";
import { FixtureProperties } from "./FixtureProperties.tsx";
import { Check, Choice, NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";
import { WALL_NAMES } from "./labels.ts";
import { SizeOptions } from "./SizeOptions.tsx";
import { SuiteChoice } from "./SuiteChoice.tsx";
import { CeilingFields, TreatmentFields } from "./TreatmentFields.tsx";
import { TrimFields } from "./TrimFields.tsx";

type Of<K extends SelItem["kind"]> = Extract<SelItem, { kind: K }>;

/** The level an item is on, and the item's place for commands. */
function useLevel(item: () => { building: string; level: string }) {
  const { place } = useContext(SessionContext);
  return {
    at: () => ({ building: item().building, level: item().level }),
    level: () => place().variant.buildings[item().building]?.levels[item().level],
  };
}

/** Which wall moves when a size is typed (R-1). */
function SideButton(props: { arrow: string; moves: string; onClick: () => void }) {
  return (
    <button
      type="button"
      class="side-button"
      data-tip={`Moves ${props.moves}. Click for the other one`}
      aria-label={`Moves ${props.moves}`}
      onClick={props.onClick}
    >
      {props.arrow}
    </button>
  );
}

export function RoomProperties(props: { item: Of<"room"> }) {
  const session = useContext(SessionContext);
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const room = () => level()?.rooms[props.item.id];
  const area = () => {
    const l = level();
    return l && roomAreas(l).get(props.item.id);
  };
  const sides = () => {
    const [l, a] = [level(), area()];
    return l && a && roomSides(levelGraph(l), a);
  };
  const floor = () => {
    const l = level();
    return l && roomFloor(l, props.item.id);
  };
  const triangle = () => {
    const l = level();
    return l && kitchenTriangle(l, props.item.id);
  };
  const homeStyle = () =>
    session.place().variant.buildings[props.item.building]?.cabinets ?? USUAL_STYLE;
  const hasCabinets = () => {
    const [l, a] = [level(), area()];
    const inside = (i: Item) => !!a && i.type === "cabinets" && inArea([i.x, i.y], a);
    return !!room()?.cabinets || (!!l && Object.values(l.items).some(inside));
  };
  /** In an attic. */
  const usable = () => {
    const b = session.place().variant.buildings[props.item.building];
    const found = b && headroom(b, props.item.level)?.areas.get(props.item.id);
    return found === undefined ? undefined : formatArea(found);
  };
  const below = () => {
    const b = session.place().variant.buildings[props.item.building];
    return b && besideLevel(b, props.item.level).below;
  };
  const change = (c: RoomChange) => ({ ...at(), id: props.item.id, ...c });
  const [wide, setWide] = createSignal<RoomSide>("right");
  const [deep, setDeep] = createSignal<RoomSide>("back");
  const sized = (side: RoomSide) => {
    const args = (size: number) => ({ ...at(), id: props.item.id, side, size });
    return {
      onPreview: (v: number) => edit.preview(resizeRoom, args(v)),
      onCommit: (v: number) => edit.run(resizeRoom, args(v)),
      onCancel: edit.cancel,
    };
  };
  return (
    <Show when={room()}>
      {(r) => (
        <Section title="Room">
          <Row label="Name">
            <TextField
              label="Name"
              value={r().name}
              suggestions={SUGGESTED_NAMES}
              onCommit={(name) => renameItem(session, props.item, name)}
            />
          </Row>
          <Row label="Use">
            <Choice
              label="Use"
              value={r().use}
              options={ROOM_USES.map((value) => ({ value, label: ROOM_NAMES[value] }))}
              onChange={(use) => edit.run(updateRoom, { ...at(), id: props.item.id, use })}
            />
          </Row>
          <SuiteRow rooms={[props.item]} />
          <PrivacyRow rooms={[props.item]} />
          <Show when={sides()}>
            {(s) => (
              <>
                <Row label="Width" hint="The clear space inside the walls">
                  <MeasureInput label="Width" kind="room" value={s().width} {...sized(wide())} />
                  <SideButton
                    arrow={wide() === "right" ? "→" : "←"}
                    moves={`the ${wide()} wall`}
                    onClick={() => setWide(wide() === "right" ? "left" : "right")}
                  />
                </Row>
                <Row label="Depth" hint="The clear space inside the walls">
                  <MeasureInput label="Depth" kind="room" value={s().depth} {...sized(deep())} />
                  <SideButton
                    arrow={deep() === "back" ? "↑" : "↓"}
                    moves={`the ${deep()} wall`}
                    onClick={() => setDeep(deep() === "back" ? "front" : "back")}
                  />
                </Row>
              </>
            )}
          </Show>
          <Show when={area()}>
            {(a) => (
              <>
                <Row label="Area">
                  <span class="prop-readonly">{formatArea(floor() ?? a().area)}</span>
                </Row>
                <Show when={usable()}>
                  {(u) => (
                    <Row label="Usable" hint="With at least 5 ft of headroom">
                      <span class="prop-readonly">{u()}</span>
                    </Row>
                  )}
                </Show>
              </>
            )}
          </Show>
          <Show when={room()?.use === "kitchen" && triangle()}>
            {(t) => (
              <Row
                label="Triangle"
                hint="Straight from front to front. A good kitchen has 4 to 9 ft on each side, and 13 to 26 ft in all"
              >
                <span class="prop-readonly kitchen-triangle">
                  <For each={t().legs}>
                    {(l) => (
                      <span>
                        {l.from} to {l.to}: {formatAbout(Math.round(l.length))}
                      </span>
                    )}
                  </For>
                  <Show when={t().total}>
                    {(all) => <strong>In all: {formatAbout(Math.round(all()))}</strong>}
                  </Show>
                  <Show when={t().missing.length}>
                    <span>No {t().missing.join(" or ")} yet</span>
                  </Show>
                </span>
              </Row>
            )}
          </Show>
          <Row label="Ceiling" hint="Above this level's floor. Usually the same as the level's">
            <MeasureInput
              label="Ceiling height"
              kind="height"
              value={r().ceiling ?? level()?.ceiling ?? 0}
              quickPicks={[
                { label: "As the level", value: level()?.ceiling ?? 0 },
                ...[84, 96, 108, 120].map((value) => ({ value })),
              ]}
              onPreview={(ceiling) => edit.preview(updateRoom, change({ ceiling }))}
              onCommit={(ceiling) =>
                edit.run(
                  updateRoom,
                  change({ ceiling: ceiling === level()?.ceiling ? null : ceiling }),
                )
              }
              onCancel={edit.cancel}
            />
          </Row>
          <Row label="Shape" hint="Of the ceiling. A vaulted one follows the roof above it">
            <Choice
              label="Ceiling shape"
              value={r().ceilingShape}
              options={[
                { value: "flat", label: "Flat" },
                { value: "vaulted", label: "Vaulted" },
                { value: "arched", label: "Arched" },
              ]}
              onChange={(ceilingShape) => edit.run(updateRoom, change({ ceilingShape }))}
            />
          </Row>
          <Show
            when={!r().openToBelow}
            fallback={
              <Row label="Floor">
                <span class="prop-readonly">None</span>
              </Row>
            }
          >
            <Row label="Floor" hint="Higher or lower than the rest of the level, such as −18 in">
              <MeasureInput
                label="Floor offset"
                kind="opening"
                signed
                value={r().floorOffset}
                quickPicks={[-18, -7, 0].map((value) => ({ value }))}
                onPreview={(floorOffset) => edit.preview(updateRoom, change({ floorOffset }))}
                onCommit={(floorOffset) => edit.run(updateRoom, change({ floorOffset }))}
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
          <Show when={below() || r().openToBelow}>
            <Row label="" hint="No floor here: for a two-story room, a loft or a gallery">
              <Check
                label="Open to below"
                checked={r().openToBelow}
                onChange={(openToBelow) => edit.run(updateRoom, change({ openToBelow }))}
              />
            </Row>
          </Show>
          <RoomColors at={{ ...at(), id: props.item.id }} room={r()} />
          <h3>Trim</h3>
          <TrimFields
            building={props.item.building}
            room={{ level: props.item.level, id: props.item.id }}
            own={r().trim}
            home={session.place().variant.buildings[props.item.building]?.trim}
          />
          <TreatmentFields
            label="On the walls"
            at={{ ...at(), room: props.item.id }}
            own={r().treatment}
          />
          <Show when={hasCabinets()}>
            <CabinetStyleFields
              own={r().cabinets}
              usual={homeStyle()}
              usualName="As the home"
              onChange={(style) =>
                edit.run(setCabinetStyle, {
                  building: props.item.building,
                  room: { level: props.item.level, id: props.item.id },
                  ...(style ? { style } : {}),
                })
              }
            />
          </Show>
          <CeilingFields at={{ ...at(), room: props.item.id }} own={r().ceilingTreatment} />
          <Row label="Label">
            <Check
              label="Show in the plan"
              checked={!level()?.dims.changes[labelKey(props.item.id)]?.hidden}
              onChange={(on) =>
                edit.run(changeDim, { ...at(), keys: [labelKey(props.item.id)], hidden: !on })
              }
            />
          </Row>
        </Section>
      )}
    </Show>
  );
}

export function WallProperties(props: { item: Of<"wall"> }) {
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const wall = () => level()?.walls[props.item.id];
  const ends = () => {
    const [l, w] = [level(), wall()];
    return l && w ? wallEnds(l, w) : undefined;
  };
  const length = () => {
    const e = ends();
    return e ? Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) : 0;
  };
  /** The right or upper end moves, unless the arrow says otherwise. */
  const [far, setFar] = createSignal(true);
  const along = () => {
    const [a, b] = ends() ?? [
      [0, 0],
      [0, 0],
    ];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const flat = Math.abs(dx) >= Math.abs(dy);
    const forward = flat ? dx > 0 : dy > 0;
    return { flat, end: forward === far() ? ("b" as const) : ("a" as const) };
  };
  const lengthArgs = (v: number) => ({
    ...at(),
    id: props.item.id,
    length: v,
    end: along().end,
  });
  const change = (c: { thickness?: number; height?: number }) => ({
    ...at(),
    ids: [props.item.id],
    ...c,
  });
  return (
    <Show when={wall()}>
      {(w) => (
        <Section title="Wall">
          <Row label="Kind">
            <Choice
              label="Kind"
              value={w().kind}
              options={WALL_KINDS.map((value) => ({
                value,
                label: value === "interior" ? "Interior wall" : WALL_NAMES[value],
              }))}
              onChange={(kind) => edit.run(updateWall, { ...at(), ids: [props.item.id], kind })}
            />
          </Row>
          <Row label="Length" hint="As drawn: from corner to corner">
            <MeasureInput
              label="Length"
              kind="room"
              value={length()}
              onPreview={(v) => edit.preview(setWallLength, lengthArgs(v))}
              onCommit={(v) => edit.run(setWallLength, lengthArgs(v))}
              onCancel={edit.cancel}
            />
            <SideButton
              arrow={along().flat ? (far() ? "→" : "←") : far() ? "↑" : "↓"}
              moves={`the ${along().flat ? (far() ? "right" : "left") : far() ? "back" : "front"} wall`}
              onClick={() => setFar(!far())}
            />
          </Row>
          <Show when={w().kind !== "divider"}>
            <Row label="Thickness">
              <MeasureInput
                label="Thickness"
                kind="thickness"
                value={wallThickness(w())}
                onPreview={(thickness) => edit.preview(updateWall, change({ thickness }))}
                onCommit={(thickness) => edit.run(updateWall, change({ thickness }))}
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
          <Show when={WALL_DEFAULTS[w().kind].height}>
            {(usual) => (
              <Row label="Height">
                <MeasureInput
                  label="Height"
                  kind="height"
                  value={w().height ?? usual()}
                  onPreview={(height) => edit.preview(updateWall, change({ height }))}
                  onCommit={(height) => edit.run(updateWall, change({ height }))}
                  onCancel={edit.cancel}
                />
              </Row>
            )}
          </Show>
          <WallSides at={{ ...at(), id: props.item.id }} level={level()} wall={w()} />
        </Section>
      )}
    </Show>
  );
}

/** Style, grille, top, sidelights and transom, as far as these can have them [OPEN-05, OPEN-06]. */
function LookRows(props: {
  openings: readonly Opening[];
  /** In outer walls. */
  outer?: boolean;
  onChange: (change: OpeningChange) => void;
}) {
  const all = (test: (t: OpeningType) => boolean) => props.openings.every((o) => test(o.type));
  const styles = () => {
    const [first, ...rest] = props.openings.map((o) => stylesOf(o.type));
    return rest.every((s) => s === first) ? first : undefined;
  };
  /** What they share, "" for nothing, or a dash if they differ. */
  const one = (key: "style" | "grille" | "head" | "sidelights" | "shutters" | "surround") => {
    const values = new Set(props.openings.map((o) => o[key] ?? ""));
    return values.size === 1 ? ([...values][0] as string) : "-";
  };
  const Pick = (p: {
    label: string;
    hint?: string;
    what: "style" | "grille" | "head" | "sidelights" | "shutters" | "surround";
    none?: string;
    names: Record<string, string>;
  }) => (
    <Row label={p.label} hint={p.hint}>
      <select
        class="prop-select"
        aria-label={p.label}
        onChange={(e) =>
          props.onChange({ [p.what]: e.currentTarget.value || null } as OpeningChange)
        }
      >
        <Show when={one(p.what) === "-"}>
          <option value="-" selected disabled>
            Different
          </option>
        </Show>
        <Show when={p.none}>
          <option value="" selected={one(p.what) === ""}>
            {p.none}
          </option>
        </Show>
        <For each={Object.entries(p.names)}>
          {([value, name]) => (
            <option value={value} selected={one(p.what) === value}>
              {name}
            </option>
          )}
        </For>
      </select>
    </Row>
  );
  return (
    <>
      <Show when={styles()}>
        {(names) => (
          <Pick
            label="Style"
            what="style"
            names={names()}
            none={one("style") === "" && !("flush" in names()) ? "Ribbed" : undefined}
          />
        )}
      </Show>
      <Show when={all(takesGrille)}>
        <Pick label="Grille" what="grille" none="None" names={GRILLE_NAMES} />
      </Show>
      <Show when={all(takesHead)}>
        <Pick
          label="Top"
          what="head"
          none="Flat"
          names={HEAD_NAMES}
          hint="An arch is within the height"
        />
      </Show>
      <Show when={props.outer && all((t) => isWindow(t) && t !== "bay")}>
        <Pick
          label="Shutters"
          what="shutters"
          none="As the building"
          names={{ none: "None", ...SHUTTER_NAMES }}
          hint="Half as wide as the window each, where there's room on both sides"
        />
      </Show>
      <Show when={props.outer && all((t) => t === "hinged" || t === "double")}>
        <Pick
          label="Surround"
          what="surround"
          none="As the building"
          names={{ none: "Casing only", ...SURROUND_NAMES }}
        />
      </Show>
      <Show when={all(takesLights)}>
        <Pick
          label="Sidelights"
          what="sidelights"
          none="None"
          names={SIDELIGHT_NAMES}
          hint="Narrow windows beside the door. They make the opening wider"
        />
        <Row label="" hint="A window over the door. It makes the opening higher">
          <Check
            label="Transom"
            checked={props.openings.every((o) => o.transom)}
            onChange={(on) => props.onChange({ transom: on ? true : null })}
          />
        </Row>
      </Show>
    </>
  );
}

export function OpeningProperties(props: { item: Of<"opening"> }) {
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const opening = () => level()?.openings[props.item.id];
  const args = (change: OpeningChange) => ({ ...at(), ids: [props.item.id], change });
  const sized = (key: "width" | "height" | "sill") => ({
    onPreview: (v: number) => edit.preview(updateOpening, args({ [key]: v })),
    onCommit: (v: number) => edit.run(updateOpening, args({ [key]: v })),
    onCancel: edit.cancel,
  });
  const types = (o: Opening): readonly OpeningType[] =>
    isDoor(o.type) || o.type === "cased" ? [...DOOR_TYPES, "cased"] : WINDOW_TYPES;
  const picks = (list: readonly number[]) => list.map((value) => ({ value }));
  const bay = (o: Opening) => o.bay ?? BAY;
  return (
    <Show when={opening()}>
      {(o) => (
        <Section title={isWindow(o().type) ? "Window" : isDoor(o().type) ? "Door" : "Opening"}>
          <Row label="Type">
            <Choice
              label="Type"
              value={o().type}
              options={types(o()).map((value) => ({ value, label: openingKind(value).name }))}
              onChange={(type) => edit.run(updateOpening, args({ type }))}
            />
          </Row>
          <Row label="Width">
            <MeasureInput
              label="Width"
              kind="opening"
              value={o().width}
              quickPicks={picks(openingKind(o().type).widths)}
              {...sized("width")}
            />
          </Row>
          <Row label="Height">
            <MeasureInput
              label="Height"
              kind="opening"
              value={o().height}
              quickPicks={picks(isWindow(o().type) ? HEIGHTS.window : HEIGHTS.door)}
              {...sized("height")}
            />
          </Row>
          <Show when={isWindow(o().type) || o().sill > 0}>
            <Row label="Sill" hint="How high it starts above the floor">
              <MeasureInput
                label="Sill height"
                kind="opening"
                min={0}
                value={o().sill}
                {...sized("sill")}
              />
            </Row>
          </Show>
          <Show when={o().type === "bay"}>
            <Row label="Depth" hint="How far out it goes from the wall">
              <MeasureInput
                label="Depth"
                kind="opening"
                min={8}
                value={bay(o()).depth}
                onPreview={(depth) =>
                  edit.preview(updateOpening, args({ bay: { ...bay(o()), depth } }))
                }
                onCommit={(depth) => edit.run(updateOpening, args({ bay: { ...bay(o()), depth } }))}
                onCancel={edit.cancel}
              />
            </Row>
            <Row label="Sides" hint="Their angle to the wall: 90° makes a box">
              <Choice
                label="Sides"
                value={String(bay(o()).angle)}
                options={BAY_ANGLES.map((a) => ({ value: String(a), label: `${a}°` }))}
                onChange={(a) =>
                  edit.run(updateOpening, args({ bay: { ...bay(o()), angle: Number(a) } }))
                }
              />
            </Row>
          </Show>
          <LookRows
            openings={[o()]}
            outer={!!outward(level() as Level, o())}
            onChange={(c) => edit.run(updateOpening, args(c))}
          />
          <Show when={FLIPS[o().type].length}>
            <Row label="Flip">
              <For each={FLIPS[o().type]}>
                {(what) => (
                  <button
                    type="button"
                    class="prop-button"
                    onClick={() => edit.run(flipOpening, { ...at(), ids: [props.item.id], what })}
                  >
                    {what === "hinge" ? "Hinge side" : "Swing"}
                  </button>
                )}
              </For>
            </Row>
          </Show>
        </Section>
      )}
    </Show>
  );
}

export function DimProperties(props: { item: Of<"dim"> }) {
  const session = useContext(SessionContext);
  const { store } = session;
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const full = () => store.model().settings.fullDims;
  const dim = () => {
    const l = level();
    return l && levelDims(l, full()).find((d) => d.key === props.item.id);
  };
  const [end, setEnd] = createSignal<"a" | "b">("b");
  const flat = () => dim()?.side === "front" || dim()?.side === "back";
  const args = (value: number) => ({
    ...at(),
    key: props.item.id,
    value,
    end: end(),
    full: full(),
  });
  return (
    <Show when={dim()}>
      {(d) => (
        <Section title="Dimension">
          <Row label="Size" hint="Changes the design: what's at one end moves">
            <MeasureInput
              label="Size"
              kind="room"
              value={d().value}
              onPreview={(v) => edit.preview(setDim, args(v))}
              onCommit={(v) => edit.run(setDim, args(v))}
              onCancel={edit.cancel}
            />
            <SideButton
              arrow={flat() ? (end() === "b" ? "→" : "←") : end() === "b" ? "↑" : "↓"}
              moves={`what's at its ${flat() ? (end() === "b" ? "right" : "left") : end() === "b" ? "back" : "front"} end`}
              onClick={() => setEnd(end() === "b" ? "a" : "b")}
            />
          </Row>
        </Section>
      )}
    </Show>
  );
}

export function NoteProperties(props: { item: Of<"note"> }) {
  const { ui } = useContext(SessionContext);
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const note = () => level()?.notes[props.item.id];
  let box: HTMLTextAreaElement | undefined;
  // A new note, or F2: straight to its text.
  createEffect(
    () => ui.renaming() === selKey(props.item),
    (now) => {
      if (!now) return;
      ui.setRenaming(undefined);
      box?.focus();
      box?.select();
    },
  );
  return (
    <Show when={note()}>
      {(n) => (
        <Section title="Note">
          <textarea
            class="prop-text"
            rows="4"
            aria-label="Text"
            ref={(el) => (box = el)}
            value={n().text}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const text = e.currentTarget.value.trimEnd();
              if (text === n().text) return;
              if (text) edit.run(updateNote, { ...at(), id: props.item.id, change: { text } });
              else edit.run(deleteItems, { ...at(), notes: [props.item.id] });
            }}
          />
        </Section>
      )}
    </Show>
  );
}

export function ManualDimProperties(props: { item: Of<"manual"> }) {
  const { level } = useLevel(() => props.item);
  const dim = () => level()?.dims.manual[props.item.id];
  return (
    <Show when={dim()}>
      {(d) => (
        <Section title="Dimension">
          <Row label="Size" hint="A dimension of your own shows a size, and doesn't change it">
            <span class="prop-readonly">{formatAbout(manualLine(d()).value)}</span>
          </Row>
        </Section>
      )}
    </Show>
  );
}

export function TracingProperties(props: { item: Of<"tracing"> }) {
  const { store, tools, ui } = useContext(SessionContext);
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const tracing = () => level()?.tracing;
  const change = (c: Partial<TracingImage>) => ({ ...at(), change: c });
  return (
    <Show when={tracing()}>
      {(t) => (
        <Section title="Tracing image">
          <Row label="File">
            <span class="prop-readonly">{store.model().assets[t().asset]?.name}</span>
          </Row>
          <Row label="Scale" hint="Mark something on the image whose length you know">
            <button
              type="button"
              class="prop-button"
              onClick={() => {
                ui.choose(props.item.building, props.item.level);
                tools.set("scaleImage");
              }}
            >
              Set by a known length
            </button>
          </Row>
          <Row label="Turned">
            <NumberField
              label="Turned"
              value={t().angle}
              min={-360}
              max={360}
              unit="°"
              onCommit={(angle) => edit.run(updateTracing, change({ angle }))}
            />
          </Row>
          <Row label="Strength" hint="How clearly it shows">
            <input
              type="range"
              aria-label="Strength"
              min="10"
              max="100"
              step="5"
              value={String(Math.round(t().opacity * 100))}
              onInput={(e) =>
                edit.preview(
                  updateTracing,
                  change({ opacity: Number(e.currentTarget.value) / 100 }),
                )
              }
              onChange={(e) =>
                edit.run(updateTracing, change({ opacity: Number(e.currentTarget.value) / 100 }))
              }
            />
          </Row>
          <Row label="Plan">
            <Check
              label="Locked in place"
              checked={t().locked}
              onChange={(locked) => edit.run(updateTracing, change({ locked }))}
            />
          </Row>
          <Row label="">
            <Check
              label="Show"
              checked={!t().hidden}
              onChange={(show) => edit.run(updateTracing, change({ hidden: !show }))}
            />
          </Row>
        </Section>
      )}
    </Show>
  );
}

export function ItemProperties(props: { item: Of<"item"> }) {
  const edit = useEdit();
  const { at, level } = useLevel(() => props.item);
  const item = () => level()?.items[props.item.id];
  const size = () => {
    const i = item();
    return i?.type === "size" ? i : undefined;
  };
  const run = () => {
    const i = item();
    return i?.type === "cabinets" ? i : undefined;
  };
  const fixture = () => {
    const i = item();
    return i?.type === "fixture" ? i : undefined;
  };
  const change = (c: Partial<SizeItem>) =>
    edit.run(updateItem, { ...at(), id: props.item.id, change: c });
  return (
    <Show
      when={size()}
      fallback={
        <>
          <Show when={run()}>
            {(r) => <CabinetProperties at={{ ...at(), id: props.item.id }} run={r()} />}
          </Show>
          <Show when={fixture()}>
            {(f) => <FixtureProperties at={{ ...at(), id: props.item.id }} item={f()} />}
          </Show>
        </>
      }
    >
      {(i) => (
        <Section title="Size rectangle">
          <Row label="Label">
            <TextField label="Label" value={i().name} onCommit={(name) => change({ name })} />
          </Row>
          <Row label="Size of" hint="Common furniture sizes">
            <select
              class="prop-select"
              aria-label="Common size"
              onChange={(e) => {
                const { name, width, depth, color } = sizePreset(e.currentTarget.value);
                change({ name, width, depth, color });
              }}
            >
              <option value="" selected disabled>
                Choose…
              </option>
              <SizeOptions />
            </select>
          </Row>
          <Row label="Width">
            <MeasureInput
              label="Width"
              kind="opening"
              slider={false}
              value={i().width}
              onCommit={(width) => change({ width })}
            />
          </Row>
          <Row label="Depth">
            <MeasureInput
              label="Depth"
              kind="opening"
              slider={false}
              value={i().depth}
              onCommit={(depth) => change({ depth })}
            />
          </Row>
          <Row label="Turned">
            <NumberField
              label="Turned"
              value={i().angle}
              min={-360}
              max={360}
              unit="°"
              onCommit={(angle) => change({ angle })}
            />
          </Row>
          <Row label="Color">
            <Choice
              label="Color"
              value={i().color}
              options={ITEM_COLORS.map((c) => ({ value: c, label: COLOR_NAMES[c] }))}
              onChange={(color) => change({ color })}
            />
          </Row>
        </Section>
      )}
    </Show>
  );
}

/** What several values are together: NaN, which shows as an empty box, if they differ. */
const shared = (list: number[]) =>
  list.every((v) => Math.abs(v - (list[0] as number)) < 0.001) ? (list[0] as number) : Number.NaN;
const sharedKind = <T extends string>(list: T[]): T | "" =>
  list.every((v) => v === list[0]) ? (list[0] as T) : "";

/** Several walls, or several openings, of one level: what they have in common [UI-06]. */
/** Who rooms are for [FLOW-06]. */
function PrivacyRow(props: { rooms: readonly Of<"room">[] }) {
  const session = useContext(SessionContext);
  const edit = useEdit();
  const rooms = () =>
    props.rooms.flatMap(
      ({ building, level, id }) =>
        session.place().variant.buildings[building]?.levels[level]?.rooms[id] ?? [],
    );
  const same = <T,>(all: T[]) => (new Set(all).size === 1 ? all[0] : undefined);
  const value = () => {
    const own = rooms().map((r) => r.privacy ?? "usual");
    return same(own) ?? "";
  };
  const usual = () => {
    const p = same(rooms().map((r) => PRIVACY[r.use]));
    return p ? `As usual: ${PRIVACY_NAMES[p].toLowerCase()}` : "As usual";
  };
  return (
    <Row
      label="Meant for"
      hint="Public rooms are for guests too. A hint tells if they have to cross a private one"
    >
      <Choice<Privacy | "usual">
        label="Meant for"
        value={value()}
        options={[
          { value: "usual", label: usual() },
          ...PRIVACIES.map((p) => ({ value: p, label: PRIVACY_NAMES[p] })),
        ]}
        onChange={(p) =>
          edit.run(setPrivacy, {
            rooms: props.rooms.map(({ building, level, id }) => ({ building, level, id })),
            privacy: p === "usual" ? null : p,
          })
        }
      />
    </Row>
  );
}

/** Which suite rooms are in [SUITE-02]. */
function SuiteRow(props: { rooms: readonly Of<"room">[] }) {
  const session = useContext(SessionContext);
  const edit = useEdit();
  const variant = () => session.place().variant;
  const value = () => {
    const all = new Set(
      props.rooms.map(({ building, level, id }) => {
        const room = variant().buildings[building]?.levels[level]?.rooms[id];
        return room && suiteOf(variant(), room);
      }),
    );
    return all.size > 1 ? "mixed" : [...all][0];
  };
  return (
    <Row label="Suite" hint="Who it's for. Tools, Suites… has them all">
      <Show
        when={Object.keys(variant().suites ?? {}).length}
        fallback={
          <button
            type="button"
            class="prop-button"
            onClick={() => void import("../dialogs/suites.tsx").then((m) => m.openSuites(session))}
          >
            Set up suites…
          </button>
        }
      >
        <SuiteChoice
          label="Suite"
          suites={Object.entries(variant().suites ?? {})}
          value={value()}
          onChange={(suite) =>
            edit.run(assignSuite, {
              rooms: props.rooms.map(({ building, level, id }) => ({ building, level, id })),
              suite,
            })
          }
        />
      </Show>
    </Row>
  );
}

export function ManyProperties(props: { items: readonly SelItem[] }) {
  const edit = useEdit();
  const same = (kind: "wall" | "opening") => {
    const list = props.items.flatMap((s) =>
      (s.kind === "wall" || s.kind === "opening") && s.kind === kind ? [s] : [],
    );
    const [first] = list;
    return first && list.length === props.items.length && list.every((s) => s.level === first.level)
      ? list
      : undefined;
  };
  const rooms = () => {
    const list = props.items.flatMap((s) => (s.kind === "room" ? [s] : []));
    return list.length === props.items.length ? list : [];
  };
  const first = () => (same("wall") ?? same("opening"))?.[0] ?? { building: "", level: "" };
  const { at, level } = useLevel(first);
  const ids = () => props.items.flatMap((s) => ("id" in s ? [s.id] : []));
  const walls = () => (same("wall") ? ids().flatMap((id) => level()?.walls[id] ?? []) : []);
  const openings = () =>
    same("opening") ? ids().flatMap((id) => level()?.openings[id] ?? []) : [];
  const wallEdits = (key: "thickness" | "height") => {
    const args = (v: number) => ({ ...at(), ids: ids(), [key]: v });
    return {
      onPreview: (v: number) => edit.preview(updateWall, args(v)),
      onCommit: (v: number) => edit.run(updateWall, args(v)),
      onCancel: edit.cancel,
    };
  };
  const openingEdits = (key: "width" | "height" | "sill") => {
    const args = (v: number) => ({ ...at(), ids: ids(), change: { [key]: v } });
    return {
      onPreview: (v: number) => edit.preview(updateOpening, args(v)),
      onCommit: (v: number) => edit.run(updateOpening, args(v)),
      onCancel: edit.cancel,
    };
  };
  /** Doors stay doors, and windows windows. */
  const types = (): readonly OpeningType[] =>
    openings().every((o) => isWindow(o.type))
      ? WINDOW_TYPES
      : openings().every((o) => !isWindow(o.type))
        ? [...DOOR_TYPES, "cased"]
        : [];
  return (
    <Section
      title={`${props.items.length} ${walls().length ? "walls" : openings().length ? "openings" : rooms().length ? "rooms" : "items"}`}
    >
      <Show when={rooms().length}>
        <SuiteRow rooms={rooms()} />
        <PrivacyRow rooms={rooms()} />
      </Show>
      <Show when={walls().length}>
        <Row label="Kind">
          <Choice
            label="Kind"
            value={sharedKind(walls().map((w) => w.kind))}
            options={WALL_KINDS.map((value) => ({
              value,
              label: value === "interior" ? "Interior wall" : WALL_NAMES[value],
            }))}
            onChange={(kind) => edit.run(updateWall, { ...at(), ids: ids(), kind })}
          />
        </Row>
        <Row label="Thickness">
          <MeasureInput
            label="Thickness"
            kind="thickness"
            value={shared(walls().map(wallThickness))}
            {...wallEdits("thickness")}
          />
        </Row>
        <Show when={walls().every((w) => WALL_DEFAULTS[w.kind].height)}>
          <Row label="Height">
            <MeasureInput
              label="Height"
              kind="height"
              value={shared(walls().map((w) => w.height ?? WALL_DEFAULTS[w.kind].height ?? 0))}
              {...wallEdits("height")}
            />
          </Row>
        </Show>
      </Show>
      <Show when={openings().length}>
        <Show when={types().length}>
          <Row label="Type">
            <Choice
              label="Type"
              value={sharedKind(openings().map((o) => o.type))}
              options={types().map((value) => ({ value, label: openingKind(value).name }))}
              onChange={(type) =>
                edit.run(updateOpening, { ...at(), ids: ids(), change: { type } })
              }
            />
          </Row>
        </Show>
        <Row label="Width">
          <MeasureInput
            label="Width"
            kind="opening"
            value={shared(openings().map((o) => o.width))}
            {...openingEdits("width")}
          />
        </Row>
        <Row label="Height">
          <MeasureInput
            label="Height"
            kind="opening"
            value={shared(openings().map((o) => o.height))}
            {...openingEdits("height")}
          />
        </Row>
        <Show when={openings().every((o) => isWindow(o.type))}>
          <Row label="Sill" hint="How high they start above the floor">
            <MeasureInput
              label="Sill height"
              kind="opening"
              min={0}
              value={shared(openings().map((o) => o.sill))}
              {...openingEdits("sill")}
            />
          </Row>
        </Show>
        <LookRows
          openings={openings()}
          outer={openings().every((o) => !!outward(level() as Level, o))}
          onChange={(change) => edit.run(updateOpening, { ...at(), ids: ids(), change })}
        />
      </Show>
      <Show when={!walls().length && !openings().length}>
        <p class="prop-empty">
          Select only walls, or only doors and windows, to change them together.
        </p>
      </Show>
    </Section>
  );
}
