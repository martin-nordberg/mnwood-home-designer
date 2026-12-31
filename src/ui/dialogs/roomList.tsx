/** The list of rooms and colors, to print or to keep as a spreadsheet [OUT-03]. */

import { For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import {
  type ColorRow,
  cellOf,
  listCsv,
  ROOM_COLUMNS,
  type RoomList,
  type RoomRow,
  roomList,
} from "../../outputs/roomList.ts";
import { fileName, saveFiles } from "../../persistence/savePicture.ts";
import { type PrintPage, printPages } from "../../plan/print.tsx";

/** Only the columns that say something: most homes have one building and no suites. */
const columnsFor = (rooms: readonly RoomRow[]) =>
  ROOM_COLUMNS.filter(
    ([key]) =>
      (key !== "building" || new Set(rooms.map((r) => r.building)).size > 1) &&
      (key !== "suite" || rooms.some((r) => r.suite)),
  );

function Rooms(props: { list: RoomList; rows: readonly RoomRow[]; total: boolean }) {
  const columns = () => columnsFor(props.list.rooms);
  return (
    <table class="room-list">
      <thead>
        <tr>
          <For each={columns()}>{([key, name]) => <th class={key}>{name}</th>}</For>
        </tr>
      </thead>
      <tbody>
        <For each={props.rows}>
          {(r) => (
            <tr>
              <For each={columns()}>{([key]) => <td class={key}>{cellOf(r, key)}</td>}</For>
            </tr>
          )}
        </For>
        <Show when={props.total}>
          <tr class="total">
            <For each={columns()}>
              {([key]) => (
                <td class={key}>
                  {key === "room"
                    ? "All rooms"
                    : key === "area"
                      ? String(Math.round(props.list.total))
                      : ""}
                </td>
              )}
            </For>
          </tr>
        </Show>
      </tbody>
    </table>
  );
}

function Colors(props: { rows: readonly ColorRow[] }) {
  return (
    <table class="room-list">
      <thead>
        <tr>
          <th />
          <th>Color</th>
          <th>Hex</th>
          <th>Where</th>
        </tr>
      </thead>
      <tbody>
        <For each={props.rows}>
          {(c) => (
            <tr>
              <td>
                <span class="swatch" style={{ background: c.hex }} />
              </td>
              <td>{c.name}</td>
              <td>{c.hex}</td>
              <td class="where">{c.where}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}

/** On letter paper, sideways. */
const PAPER = [11, 8.5] as const;
const ROOMS = 18;
const COLORS = 14;
const chunks = <T,>(all: readonly T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

function listPages(title: string, list: RoomList): PrintPage[] {
  const date = new Date().toLocaleDateString("en-US", { dateStyle: "long" });
  const rooms = chunks(list.rooms, ROOMS);
  const page = (name: string, body: PrintPage["body"]): PrintPage => ({
    size: PAPER,
    body: () => (
      <div class="list-page">
        <h1>{title}</h1>
        <p>
          {name} · {date}
        </p>
        {body()}
      </div>
    ),
  });
  return [
    ...rooms.map((rows, i) =>
      page("Rooms", () => <Rooms list={list} rows={rows} total={i === rooms.length - 1} />),
    ),
    ...chunks(list.colors, COLORS).map((rows) =>
      page(`Colors: ${schemeNames(list)}`, () => <Colors rows={rows} />),
    ),
  ];
}
const schemeNames = ({ schemes: [indoor, outdoor] }: RoomList) =>
  `${indoor} indoors, ${outdoor} outdoors`;

export async function openRoomList(session: Session): Promise<void> {
  const { store, place, ui, dialogs } = session;
  const { title } = store.current().meta;
  const list = roomList(store.current(), place().variant);
  const answer = await dialogs.ask({
    title: "Rooms and colors",
    wide: true,
    body: () => (
      <div class="list-preview">
        <Rooms list={list} rows={list.rooms} total />
        <h3>Colors: {schemeNames(list)}</h3>
        <Show when={list.colors.length} fallback={<p>Nothing is painted yet.</p>}>
          <Colors rows={list.colors} />
        </Show>
      </div>
    ),
    buttons: [
      { label: "Close", value: "close" },
      { label: "Save as CSV", value: "csv" },
      { label: "Print…", value: "print", primary: true },
    ],
    dismissValue: "close",
  });
  if (answer === "print") printPages(listPages(title, list));
  if (answer !== "csv") return;
  try {
    // The mark at the start tells Excel that it's Unicode.
    const make = async () => new Blob(["\uFEFF", listCsv(list)], { type: "text/csv" });
    await saveFiles([{ name: `${fileName(title)} rooms`, make }], {
      description: "Spreadsheet",
      type: "text/csv",
      extension: ".csv",
    });
  } catch (e) {
    ui.notify(`The list couldn't be saved: ${(e as Error).message}`, "error");
  }
}
