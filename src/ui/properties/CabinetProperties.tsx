/** Properties of cabinets: the run, and one of what's in it [FIX-01, FIX-02, FIX-12]. */

import { createMemo, For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import {
  changeUnit,
  divideUnit,
  fillAgain,
  removeUnit,
  setCabinetStyle,
  swapUnit,
  unitName,
} from "../../commands/cabinets.ts";
import { paint } from "../../commands/finishes.ts";
import { updateItem } from "../../commands/items.ts";
import {
  APPLIANCES,
  CABINETS,
  FRONTS,
  SINK_FRONT,
  SINKS,
  TOE,
  usualFront,
} from "../../data/cabinets.ts";
import { ROLES } from "../../data/looks.ts";
import { styleOf } from "../../derive/cabinetPieces.ts";
import { boxHeight, onRun, roomUnder } from "../../derive/cabinetRuns.ts";
import type {
  ApplianceType,
  CabinetRun,
  CabinetStyle,
  CabinetUnit,
  FrontNode,
  Role,
  SinkType,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { CabinetStyleFields } from "./CabinetStyleFields.tsx";
import { FinishField } from "./FinishField.tsx";
import { FrontEditor } from "./FrontEditor.tsx";
import { Check, Choice, NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";
import { RunFront } from "./RunFront.tsx";
import { CornerButtons, ShapeFields } from "./ShapeFields.tsx";

export interface ItemAt {
  building: string;
  level: string;
  id: string;
}

export function CabinetProperties(props: { at: ItemAt; run: CabinetRun }) {
  const edit = useEdit();
  const { ui, place } = useContext(SessionContext);
  const run = () => props.run;
  const building = () => place().variant.buildings[props.at.building];
  const room = () => {
    const level = building()?.levels[props.at.level];
    return level && roomUnder(level, [run().x, run().y])?.room;
  };
  const style = () => styleOf(run(), building()?.cabinets, room());
  const change = (c: Partial<CabinetRun>, label?: string) => ({
    ...props.at,
    change: c,
    ...(label ? { label } : {}),
  });
  /** Its left end and its back stay. */
  const sized = (c: { width?: number; depth?: number }) => {
    const { width, depth } = { ...run(), ...c };
    const [x, y] = onRun(run(), width / 2, run().depth - depth / 2);
    return change({ ...c, x, y }, "Resize cabinets");
  };
  const unit = createMemo(() => run().units.find((u) => u.id === ui.unit()));
  const role = (): Role => (run().kind === "island" ? "island" : "cabinet");
  const finish = (label: string, r: Role, key: string) => (
    <FinishField
      label={label}
      role={r}
      value={run().finishes?.[key]}
      usual={ROLES[r].base}
      usualName="As the room"
      onChange={(b) =>
        edit.run(paint, {
          targets: [
            {
              kind: "own",
              building: props.at.building,
              level: props.at.level,
              own: { kind: "item", id: props.at.id, key },
            },
          ],
          ...b,
        })
      }
    />
  );
  return (
    <>
      <Section title={CABINETS[run().kind].name}>
        <RunFront run={run()} style={style()} />
        <p class="prop-note">Click one of them above, or again in the plan, to change it.</p>
        <Row label="Name">
          <TextField
            label="Name"
            value={run().name}
            onCommit={(name) => edit.run(updateItem, change({ name }))}
          />
        </Row>
        <Row label="Length">
          <MeasureInput
            label="Length"
            kind="opening"
            slider={false}
            value={run().width}
            onCommit={(width) => edit.run(updateItem, sized({ width }))}
          />
        </Row>
        <Row label="Depth">
          <MeasureInput
            label="Depth"
            kind="opening"
            slider={false}
            value={run().depth}
            onCommit={(depth) => edit.run(updateItem, sized({ depth }))}
          />
        </Row>
        <Row label="Height" hint={CABINETS[run().kind].counter ? "With the countertop" : undefined}>
          <MeasureInput
            label="Height"
            kind="opening"
            slider={false}
            limit={{ min: 10, max: 120 }}
            value={run().height}
            onCommit={(height) => edit.run(updateItem, change({ height }, "Resize cabinets"))}
          />
        </Row>
        <Show when={run().kind === "wall"}>
          <Row label="Over the floor">
            <MeasureInput
              label="Over the floor"
              kind="opening"
              slider={false}
              limit={{ min: 0, max: 120 }}
              value={run().z}
              onCommit={(z) => edit.run(updateItem, change({ z }, "Move cabinets"))}
            />
          </Row>
        </Show>
        <Row label="Turned">
          <NumberField
            label="Turned"
            value={run().angle}
            min={-360}
            max={360}
            unit="°"
            onCommit={(angle) => edit.run(updateItem, change({ angle }, "Turn cabinets"))}
          />
        </Row>
        <Show when={run().kind === "island"}>
          <Row label="" hint="The countertop goes out 12 inches behind the cabinets">
            <Check
              label="Seats behind it"
              checked={!!run().seats}
              onChange={(on) =>
                edit.run(updateItem, change({ seats: on ? true : undefined }, "Change island"))
              }
            />
          </Row>
        </Show>
        <CabinetStyleFields
          own={run().style}
          usual={styleOf({}, building()?.cabinets, room())}
          usualName={room()?.cabinets ? "As the room" : "As the home"}
          kind={run().kind}
          onChange={(style) =>
            edit.run(setCabinetStyle, {
              building: props.at.building,
              run: { level: props.at.level, id: props.at.id },
              ...(style ? { style } : {}),
            })
          }
        />
        <Row label="" hint="Everything that doesn't keep its width, in even sizes">
          <button type="button" class="prop-button" onClick={() => edit.run(fillAgain, props.at)}>
            Fill again
          </button>
        </Row>
      </Section>
      <Show when={unit()}>
        {(u) => <UnitProperties at={props.at} run={run()} unit={u()} style={style()} />}
      </Show>
      <Section title="Colors">
        {unit() ? finish("This cabinet", role(), `unit/${unit()?.id}`) : undefined}
        <Show when={run().kind === "seat"}>{finish("Cushion", "accent", "cushion")}</Show>
        <Show when={CABINETS[run().kind].counter}>
          {finish("Countertop", "counter", "counter")}
        </Show>
        {finish("Handles", "hardware", "hardware")}
      </Section>
    </>
  );
}

const same = (a: FrontNode, b: FrontNode) => JSON.stringify(a) === JSON.stringify(b);

function UnitProperties(props: {
  at: ItemAt;
  run: CabinetRun;
  unit: CabinetUnit;
  style: CabinetStyle;
}) {
  const edit = useEdit();
  const { ui, dialogs, cabinets } = useContext(SessionContext);
  const unit = () => props.unit;
  const at = () => ({ ...props.at, unit: unit().id });
  const kind = () => props.run.kind;
  const cabinet = () => {
    const c = unit().content;
    return c.kind === "cabinet" ? c : undefined;
  };
  const what = () => {
    const c = unit().content;
    if (c.kind === "appliance") return `appliance:${c.type}`;
    return c.kind === "cabinet" && c.sink ? `sink:${c.sink}` : c.kind;
  };
  const low = () => CABINETS[kind()].counter;
  const appliances = () =>
    (Object.keys(APPLIANCES) as ApplianceType[]).filter((t) =>
      APPLIANCES[t].kinds.includes(kind()),
    );
  const fronts = () => FRONTS.filter((f) => f.kinds.includes(kind()));
  const front = () => cabinet()?.front ?? (cabinet()?.sink ? SINK_FRONT : usualFront(kind()));
  const chosen = () => fronts().find((f) => same(f.front, front()))?.id ?? "own";
  const setWhat = (v: string) => {
    const [k, type] = v.split(":");
    const content: CabinetUnit["content"] =
      k === "appliance"
        ? { kind: "appliance", type: type as ApplianceType }
        : k === "sink"
          ? { kind: "cabinet", sink: type as SinkType, front: SINK_FRONT }
          : { kind: k as "cabinet" | "filler" | "gap" };
    const width =
      k === "appliance"
        ? APPLIANCES[type as ApplianceType].width
        : k === "sink"
          ? Math.max(unit().width, SINKS[type as SinkType].width)
          : undefined;
    edit.run(changeUnit, { ...at(), content, ...(width ? { width } : {}) });
  };
  const save = async () => {
    const { askText } = await import("../dialogs/prompt.tsx");
    const name = await askText(dialogs, {
      title: "Save to my cabinets",
      label: "Name",
      value: "Custom cabinet",
      ok: "Save",
      message: "One with the same name is replaced.",
    });
    if (!name) return;
    const { id: _, pinned: _pinned, ...own } = unit();
    const { height, depth, z } = props.run;
    cabinets.save({ name, kind: kind(), height, depth, z, unit: own });
    ui.notify(`“${name}” is in the cabinet tool now, under My cabinets.`);
  };
  const options = () => [
    { value: "cabinet", label: "Cabinet" },
    ...(low()
      ? (Object.keys(SINKS) as SinkType[]).map((s) => ({
          value: `sink:${s}`,
          label: `Cabinet with ${SINKS[s].name.toLowerCase()}`,
        }))
      : []),
    ...appliances().map((t) => ({ value: `appliance:${t}`, label: APPLIANCES[t].name })),
    { value: "filler", label: "Filler" },
    { value: "gap", label: "Open space" },
    ...(unit().content.kind === "corner" ? [{ value: "corner", label: "Corner" }] : []),
  ];
  return (
    <Section title={unitName(unit())}>
      <Show
        when={unit().content.kind !== "corner"}
        fallback={
          <>
            <p class="prop-note">Another run stands in front of it. It goes when that run does.</p>
            <div class="prop-buttons">
              <CornerButtons at={props.at} run={props.run} unit={unit()} />
            </div>
          </>
        }
      >
        <Row label="What">
          <Choice label="What" value={what()} options={options()} onChange={setWhat} />
        </Row>
        <Row label="Width">
          <MeasureInput
            label="Width"
            kind="opening"
            slider={false}
            value={unit().width}
            onCommit={(width) => edit.run(changeUnit, { ...at(), width, label: "Resize cabinet" })}
          />
        </Row>
        <Row label="" hint="Filling the run again leaves it as it is">
          <Check
            label="Keep this width"
            checked={!!unit().pinned}
            onChange={(pinned) => edit.run(changeUnit, { ...at(), pinned })}
          />
        </Row>
        <Show when={cabinet()}>
          <Row label="Front">
            <Choice
              label="Front"
              value={chosen()}
              options={[
                ...fronts().map((f) => ({ value: f.id, label: f.name })),
                ...(chosen() === "own" ? [{ value: "own", label: "Its own" }] : []),
              ]}
              onChange={(id) => {
                const f = fronts().find((x) => x.id === id);
                const c = cabinet();
                if (f && c)
                  edit.run(changeUnit, {
                    ...at(),
                    content: { ...c, front: f.front },
                    label: "Change cabinet front",
                  });
              }}
            />
          </Row>
        </Show>
        <Show when={cabinet() || unit().content.kind === "appliance"}>
          <CabinetStyleFields
            own={unit().style}
            usual={props.style}
            usualName="As the others"
            kind="base"
            onChange={(style) =>
              edit.run(changeUnit, { ...at(), style: style ?? null, label: "Change cabinet style" })
            }
          />
        </Show>
        <Show when={cabinet()}>
          {(c) => (
            <>
              <FrontEditor
                front={front()}
                width={unit().width}
                height={
                  (unit().shape?.height ?? boxHeight(props.run)) - (CABINETS[kind()].toe ? TOE : 0)
                }
                onChange={(f) =>
                  edit.run(changeUnit, {
                    ...at(),
                    content: { ...c(), front: f },
                    label: "Change cabinet front",
                  })
                }
              />
              <ShapeFields at={props.at} run={props.run} unit={unit()} />
              <div class="prop-buttons">
                <button
                  type="button"
                  class="prop-button"
                  data-tip="For this design and others: it's in the cabinet tool, under My cabinets"
                  onClick={() => void save()}
                >
                  Save to my cabinets…
                </button>
              </div>
            </>
          )}
        </Show>
        <div class="prop-buttons">
          <For
            each={
              [
                ["◂", "Move left", () => edit.run(swapUnit, { ...at(), by: -1 })],
                ["▸", "Move right", () => edit.run(swapUnit, { ...at(), by: 1 })],
                ["Make two", "Two of half its width", () => edit.run(divideUnit, at())],
                [
                  "Remove",
                  "The others fill its place",
                  () => {
                    edit.run(removeUnit, at());
                    ui.setUnit(undefined);
                  },
                ],
              ] as [string, string, () => void][]
            }
          >
            {([text, title, click]) => (
              <button
                type="button"
                class="prop-button"
                data-tip={title}
                aria-label={text.length > 1 ? text : title}
                onClick={click}
              >
                {text}
              </button>
            )}
          </For>
        </div>
      </Show>
    </Section>
  );
}
