/**
 * The tree [UI-03]: the site, then each building with its levels, their rooms and walls. Click
 * selects, and also makes a building or level the one being edited. Shift- or Ctrl-click adds.
 * Double-click or F2 renames. Right click, or a pen held still, opens the menu.
 */

import type { JSX } from "@solidjs/web";
import { createSignal, For, Show, useContext } from "solid-js";
import { renameItem } from "../../app/actions.ts";
import { type SelItem, selKey } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { openingKind } from "../../data/openings.ts";
import type { BuildingId, LevelId } from "../../model/types.ts";
import { WALL_NAMES } from "../properties/labels.ts";

export function DesignTree() {
  const session = useContext(SessionContext);
  const { place } = session;
  return (
    <div class="parts-tree">
      <div class="tree-head">Design</div>
      <ul class="tree">
        <Row item={{ kind: "site" }} name="Site" />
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
  const items = () => Object.keys(level()?.items ?? {});
  const openingName = (id: string, i: number) => {
    const type = level()?.openings[id]?.type;
    return type ? `${openingKind(type).name} ${i + 1}` : "";
  };
  const wallName = (id: string, i: number) => {
    const kind = level()?.walls[id]?.kind;
    return kind ? `${WALL_NAMES[kind]} ${i + 1}` : "";
  };
  return (
    <Row
      item={{ kind: "level", ...at() }}
      name={level()?.name ?? ""}
      current={place().levelId === props.id}
      rename
      count={
        (level()?.tracing ? 1 : 0) +
        rooms().length +
        walls().length +
        openings().length +
        items().length
      }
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
      <For each={walls()}>
        {(id, i) => <Row item={{ kind: "wall", ...at(), id }} name={wallName(id, i())} />}
      </For>
      <For each={openings()}>
        {(id, i) => <Row item={{ kind: "opening", ...at(), id }} name={openingName(id, i())} />}
      </For>
      <For each={items()}>
        {(id) => (
          <Row
            item={{ kind: "item", ...at(), id }}
            name={level()?.items[id]?.name || "Size rectangle"}
            rename
          />
        )}
      </For>
    </Row>
  );
}

function Row(props: {
  item: SelItem;
  name: string;
  /** The building or level being edited. */
  current?: boolean;
  rename?: boolean;
  count?: number;
  children?: JSX.Element;
}) {
  const session = useContext(SessionContext);
  const { selection, ui } = session;
  const [open, setOpen] = createSignal(true);
  const key = () => selKey(props.item);
  const choose = () => {
    const s = props.item;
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
    if (name !== undefined && name !== props.name && "building" in props.item)
      renameItem(session, props.item, name);
  };
  return (
    <li>
      <div
        class={["tree-row", { selected: selection.has(props.item), current: !!props.current }]}
        role="none"
        onContextMenu={menu}
      >
        <Show when={props.count} fallback={<span class="tree-caret" />}>
          <button
            type="button"
            class="tree-caret"
            aria-label={open() ? `Close ${props.name}` : `Open ${props.name}`}
            aria-expanded={open() ? "true" : "false"}
            onClick={() => setOpen(!open())}
          >
            {open() ? "▾" : "▸"}
          </button>
        </Show>
        <Show
          when={ui.renaming() === key()}
          fallback={
            <button
              type="button"
              class="tree-name"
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
      </div>
      <Show when={props.count && open()}>
        <ul class="tree-children">{props.children}</ul>
      </Show>
    </li>
  );
}
