/**
 * The tree [UI-03]: the site, then each building with its levels, their rooms and walls. Click
 * selects, and also makes a building or level the one being edited. Shift- or Ctrl-click adds.
 * Double-click or F2 renames. Right click opens the menu.
 */

import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, For, Show, untrack, useContext } from "solid-js";
import { renameItem } from "../../app/actions.ts";
import { type SelItem, selKey } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { goToSite } from "../../app/site.ts";
import { openingKind } from "../../data/openings.ts";
import type { BuildingId, Item, LevelId } from "../../model/types.ts";
import { Icon } from "../icons.tsx";
import { WALL_NAMES } from "../properties/labels.ts";

export function DesignTree() {
  const session = useContext(SessionContext);
  const { place } = session;
  const features = () => Object.keys(place().variant.site.features);
  return (
    <div class="parts-tree">
      <div class="tree-head">Design</div>
      <ul class="tree">
        <Row
          item={{ kind: "site" }}
          name="Site"
          current={!!place().site}
          count={features().length}
          holds={(s) => s.kind === "feature"}
        >
          <For each={features()}>
            {(id) => (
              <Row
                item={{ kind: "feature", id }}
                name={place().variant.site.features[id]?.name ?? ""}
                rename
              />
            )}
          </For>
        </Row>
        <For each={place().variant.buildingOrder}>{(id) => <BuildingRow id={id} />}</For>
      </ul>
    </div>
  );
}

function BuildingRow(props: { id: BuildingId }) {
  const { place } = useContext(SessionContext);
  const b = () => place().variant.buildings[props.id];
  // The top level comes first, as the building stands.
  const levels = () => [...(b()?.levelOrder ?? [])].reverse();
  return (
    <Row
      item={{ kind: "building", building: props.id }}
      name={b()?.name ?? ""}
      current={place().buildingId === props.id}
      rename
      count={levels().length}
      holds={(s) => "building" in s && s.kind !== "building" && s.building === props.id}
    >
      <For each={levels()}>{(id) => <LevelRow building={props.id} id={id} />}</For>
    </Row>
  );
}

function LevelRow(props: { building: BuildingId; id: LevelId }) {
  const { place } = useContext(SessionContext);
  const level = () => place().variant.buildings[props.building]?.levels[props.id];
  const at = () => ({ building: props.building, level: props.id });
  const rooms = () => Object.keys(level()?.rooms ?? {});
  const walls = () => Object.keys(level()?.walls ?? {});
  const openings = () => Object.keys(level()?.openings ?? {});
  const items = (type: Item["type"]) =>
    Object.entries(level()?.items ?? {}).flatMap(([id, i]) => (i.type === type ? [id] : []));
  const stairs = () =>
    Object.entries(place().variant.buildings[props.building]?.stairs ?? {}).flatMap(([id, s]) =>
      s.from === props.id ? [id] : [],
    );
  const roofs = () =>
    Object.entries(place().variant.buildings[props.building]?.roofs ?? {}).flatMap(([id, r]) =>
      r.level === props.id ? [id] : [],
    );
  const dormers = () => {
    const b = place().variant.buildings[props.building];
    return Object.entries(b?.dormers ?? {}).flatMap(([id, d]) =>
      b?.roofs[d.roof]?.level === props.id ? [id] : [],
    );
  };
  const chimneys = () =>
    Object.entries(place().variant.buildings[props.building]?.chimneys ?? {}).flatMap(([id, c]) =>
      c.from === props.id ? [id] : [],
    );
  const platforms = () =>
    Object.entries(place().variant.buildings[props.building]?.platforms ?? {}).flatMap(([id, p]) =>
      p.level === props.id ? [id] : [],
    );
  const numbered = (name: string, list: readonly string[], i: number) =>
    list.length > 1 ? `${name} ${i + 1}` : name;
  const stairName = (id: string, i: number) => {
    const s = place().variant.buildings[props.building]?.stairs[id];
    const name = s?.drop === undefined ? "Stairs" : "Outdoor steps";
    return stairs().length > 1 ? `${name} ${i + 1}` : name;
  };
  const inWall = (id: string) => openings().filter((o) => level()?.openings[o]?.host.wall === id);
  const openingName = (id: string) => {
    const type = level()?.openings[id]?.type;
    return type ? `${openingKind(type).name} ${openings().indexOf(id) + 1}` : "";
  };
  const wallName = (id: string, i: number) => {
    const kind = level()?.walls[id]?.kind;
    return kind ? `${WALL_NAMES[kind]} ${i + 1}` : "";
  };
  return (
    <Row
      item={{ kind: "level", ...at() }}
      name={level()?.name ?? ""}
      current={place().buildingId === props.building && place().levelId === props.id}
      rename
      extra={<Eye {...at()} name={level()?.name ?? ""} />}
      count={
        (level()?.tracing ? 1 : 0) +
        rooms().length +
        walls().length +
        Object.keys(level()?.items ?? {}).length +
        stairs().length +
        dormers().length +
        chimneys().length +
        platforms().length +
        roofs().length
      }
      holds={(s) => "level" in s && s.level === props.id && s.building === props.building}
    >
      <Show when={level()?.tracing}>
        <Row item={{ kind: "tracing", ...at() }} name="Tracing image" />
      </Show>
      <For each={rooms()}>
        {(id) => (
          <Row
            item={{ kind: "room", ...at(), id }}
            name={level()?.rooms[id]?.name || "Room"}
            rename
          />
        )}
      </For>
      <For each={roofs()}>
        {(id) => (
          <Row
            item={{ kind: "roof", ...at(), id }}
            name={place().variant.buildings[props.building]?.roofs[id]?.name ?? "Roof"}
            holds={(s) => s.kind === "roofEdge" && s.id.startsWith(`${id}/`)}
            rename
          />
        )}
      </For>
      <For each={platforms()}>
        {(id) => (
          <Row
            item={{ kind: "platform", ...at(), id }}
            name={place().variant.buildings[props.building]?.platforms[id]?.name ?? "Porch"}
            rename
          />
        )}
      </For>
      <For each={dormers()}>
        {(id, i) => (
          <Row item={{ kind: "dormer", ...at(), id }} name={numbered("Dormer", dormers(), i())} />
        )}
      </For>
      <For each={chimneys()}>
        {(id, i) => (
          <Row
            item={{ kind: "chimney", ...at(), id }}
            name={numbered("Chimney", chimneys(), i())}
          />
        )}
      </For>
      <For each={stairs()}>
        {(id, i) => <Row item={{ kind: "stair", ...at(), id }} name={stairName(id, i())} />}
      </For>
      <Folder
        name="Walls"
        count={walls().length}
        holds={(s) =>
          (s.kind === "wall" || s.kind === "opening") &&
          s.level === props.id &&
          s.building === props.building
        }
      >
        <For each={walls()}>
          {(id, i) => (
            <Row
              item={{ kind: "wall", ...at(), id }}
              name={wallName(id, i())}
              count={inWall(id).length}
              holds={(s) => s.kind === "opening" && inWall(id).includes(s.id)}
              closed
            >
              <For each={inWall(id)}>
                {(o) => <Row item={{ kind: "opening", ...at(), id: o }} name={openingName(o)} />}
              </For>
            </Row>
          )}
        </For>
      </Folder>
      <For each={ITEM_FOLDERS}>
        {([type, name, single]) => (
          <Folder
            name={name}
            count={items(type).length}
            holds={(s) =>
              s.kind === "item" &&
              s.level === props.id &&
              s.building === props.building &&
              items(type).includes(s.id)
            }
          >
            <For each={items(type)}>
              {(id) => (
                <Row
                  item={{ kind: "item", ...at(), id }}
                  name={level()?.items[id]?.name || single}
                  rename
                />
              )}
            </For>
          </Folder>
        )}
      </For>
    </Row>
  );
}

/** Shows or hides a level in 3-D [LEVEL-04]. */
function Eye(props: { building: BuildingId; level: LevelId; name: string }) {
  const { ui } = useContext(SessionContext);
  const shown = () => ui.levelShown(props.building, props.level);
  return (
    <button
      type="button"
      class={["tree-eye", { off: !shown() }]}
      data-tip={shown() ? "Hide this level in 3-D" : "Show this level in 3-D"}
      aria-label={`Show ${props.name} in 3-D`}
      aria-pressed={shown() ? "true" : "false"}
      onClick={() => ui.toggleLevel(props.building, props.level)}
    >
      <Icon name={shown() ? "eye" : "eyeOff"} />
    </button>
  );
}

/** Opens by itself when something inside is chosen elsewhere, such as in the plan. */
function createOpen(start: boolean, holds: () => ((s: SelItem) => boolean) | undefined) {
  const { selection } = useContext(SessionContext);
  const [open, setOpen] = createSignal(start);
  createEffect(
    () => {
      const [one, inside] = [selection.one(), holds()];
      return one && inside?.(one) ? selKey(one) : undefined;
    },
    (key) => {
      if (key) setOpen(true);
    },
  );
  return [open, setOpen] as const;
}

function Caret(props: { name: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      class="tree-caret"
      aria-label={props.open ? `Close ${props.name}` : `Open ${props.name}`}
      aria-expanded={props.open ? "true" : "false"}
      onClick={props.onToggle}
    >
      {props.open ? "▾" : "▸"}
    </button>
  );
}

const ITEM_FOLDERS: [Item["type"], string, string][] = [
  ["cabinets", "Cabinets", "Cabinets"],
  ["fixture", "Fixtures", "Fixture"],
  ["size", "Size rectangles", "Size rectangle"],
];

/** A group that isn't an item itself. It starts closed: a house has a lot of walls. */
function Folder(props: {
  name: string;
  count: number;
  holds: (s: SelItem) => boolean;
  children: JSX.Element;
}) {
  const [open, setOpen] = createOpen(false, () => props.holds);
  return (
    <Show when={props.count}>
      <li>
        <div class="tree-row folder">
          <Caret name={props.name} open={open()} onToggle={() => setOpen(!open())} />
          <button type="button" class="tree-name" onClick={() => setOpen(!open())}>
            {`${props.name} (${props.count})`}
          </button>
        </div>
        <Show when={open()}>
          <ul class="tree-children">{props.children}</ul>
        </Show>
      </li>
    </Show>
  );
}

function Row(props: {
  item: SelItem;
  name: string;
  /** The building or level being edited. */
  current?: boolean;
  rename?: boolean;
  count?: number;
  /** Is this one of the things inside it? */
  holds?: (s: SelItem) => boolean;
  /** A button at its end. */
  extra?: JSX.Element;
  /** Starts closed. */
  closed?: boolean;
  children?: JSX.Element;
}) {
  const session = useContext(SessionContext);
  const { selection, ui } = session;
  const key = () => selKey(props.item);
  const [open, setOpen] = createOpen(
    untrack(() => !props.closed),
    () => props.holds,
  );
  let row: HTMLDivElement | undefined;
  // The one that's chosen is always in sight.
  createEffect(
    () => {
      const one = selection.one();
      return !!one && selKey(one) === key();
    },
    (chosen) => {
      if (chosen) row?.scrollIntoView({ block: "nearest" });
    },
  );
  const choose = () => {
    const s = props.item;
    if (s.kind === "site" || s.kind === "feature") goToSite(session);
    if (s.kind === "building") ui.choose(s.building);
    if ("level" in s) ui.choose(s.building, s.level);
  };
  const pick = (e: MouseEvent) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) return selection.toggle(props.item);
    selection.set([props.item]);
    choose();
  };
  const menu = (e: MouseEvent) => {
    e.preventDefault();
    if (!selection.has(props.item)) selection.set([props.item]);
    ui.openContextMenu({ x: e.clientX, y: e.clientY, target: props.item });
  };
  const finish = (name: string | undefined) => {
    if (ui.renaming() !== key()) return;
    ui.setRenaming(undefined);
    if (name !== undefined && name !== props.name && props.item.kind !== "site")
      renameItem(session, props.item, name);
  };
  return (
    <li>
      <div
        class={["tree-row", { selected: selection.has(props.item), current: !!props.current }]}
        role="none"
        ref={(el) => (row = el)}
        onContextMenu={menu}
      >
        <Show when={props.count} fallback={<span class="tree-caret" />}>
          <Caret name={props.name} open={open()} onToggle={() => setOpen(!open())} />
        </Show>
        <Show
          when={ui.renaming() === key()}
          fallback={
            <button
              type="button"
              class="tree-name"
              data-tip={props.name}
              aria-pressed={selection.has(props.item) ? "true" : "false"}
              onClick={pick}
              onDblClick={() => props.rename && ui.setRenaming(key())}
            >
              {props.name}
            </button>
          }
        >
          <input
            class="tree-rename"
            aria-label={`Name of ${props.name}`}
            value={props.name}
            ref={(el) => queueMicrotask(() => el.select())}
            onKeyDown={(e) => {
              if (e.key === "Enter") finish(e.currentTarget.value);
              else if (e.key === "Escape") finish(undefined);
              else return;
              e.stopPropagation();
            }}
            onBlur={(e) => finish(e.currentTarget.value)}
          />
        </Show>
        {props.extra}
      </div>
      <Show when={props.count && open()}>
        <ul class="tree-children">{props.children}</ul>
      </Show>
    </li>
  );
}
