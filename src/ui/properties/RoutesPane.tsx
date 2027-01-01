/** Daily routines, with how far they go [FLOW-03]. It takes the place of the properties. */

import { createMemo, For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { addRoutines, changeRoutine, deleteRoutine } from "../../commands/routines.ts";
import { allStops, type RoutineWay, stopName, usualRoutines } from "../../flow/routines.ts";
import { newId } from "../../model/ids.ts";
import type { Routine, RoutineId, Stop } from "../../model/types.ts";
import { walked, wayText } from "../../tools/route.ts";
import { Check, NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";
import { routineTint } from "./routineTint.ts";

export function RoutesPane() {
  const { ui, store, place, flow } = useContext(SessionContext);
  const edit = useEdit();
  const routines = () => Object.entries(place().variant.routines ?? {});
  const ways = () => flow.ways().get(store.variant());
  const week = (all: [RoutineId, Routine][], w: ReadonlyMap<RoutineId, RoutineWay> | undefined) =>
    all.reduce((sum, [id, r]) => sum + (w?.get(id)?.length ?? 0) * r.times, 0);
  const add = (list: Routine[]) => {
    const made = list.map((r): [RoutineId, Routine] => [newId(), r]);
    edit.run(addRoutines, { routines: Object.fromEntries(made) });
    return made[0]?.[0];
  };
  const fresh = (): Routine => {
    const names = new Set(routines().map(([, r]) => r.name));
    let n = routines().length + 1;
    while (names.has(`Routine ${n}`)) n++;
    return { name: `Routine ${n}`, times: 7, stops: [] };
  };
  /** Names of the routines in any variant, with each one's lengths. */
  const compared = () => {
    const { variants, variantOrder } = store.model();
    const rows = new Map<string, Map<string, number | undefined>>();
    for (const v of variantOrder)
      for (const [id, r] of Object.entries(variants[v]?.routines ?? {})) {
        const row = rows.get(r.name) ?? new Map<string, number | undefined>();
        rows.set(r.name, row.set(v, flow.ways().get(v)?.get(id)?.length));
      }
    return { ids: variantOrder, rows: [...rows] };
  };
  return (
    <>
      <Section title="Route">
        <p class="prop-note">
          Click two places in the plan to see the way between them. Or keep what you do every day as
          routines.
        </p>
      </Section>
      <Section title="Daily routines">
        <For each={routines()} keyed={([id]) => id}>
          {(entry, n) => (
            <RoutineFields
              id={entry()[0]}
              routine={entry()[1]}
              tint={routineTint(n())}
              way={ways()?.get(entry()[0])}
            />
          )}
        </For>
        <div class="routine-buttons">
          <button type="button" onClick={() => flow.setAdding(add([fresh()]))}>
            Add routine
          </button>
          <Show when={!routines().length}>
            <button
              type="button"
              data-tip="Getting up, groceries, laundry and guests, as far as the home has the rooms"
              onClick={() => {
                const list = usualRoutines(place().variant);
                if (list.length) add(list);
                else ui.notify("Name some rooms first, such as Kitchen and Bedroom");
              }}
            >
              Add the usual ones
            </button>
          </Show>
        </div>
        <Show when={routines().length}>
          <Row label="In a week">{walked(week(routines(), ways()))}</Row>
          <Check
            label="Traffic map"
            checked={ui.trafficShown()}
            onChange={(on) => ui.setTrafficShown(on)}
          />
        </Show>
      </Section>
      <Show when={compared().ids.length > 1 && compared().rows.length}>
        <Section title="Variants compared">
          <table class="routine-table">
            <thead>
              <tr>
                <th />
                <For each={compared().ids}>{(v) => <th>{store.model().variants[v]?.name}</th>}</For>
              </tr>
            </thead>
            <tbody>
              <For each={compared().rows} keyed={([name]) => name}>
                {(row) => (
                  <tr>
                    <th>{row()[0]}</th>
                    <For each={compared().ids}>
                      {(v) => {
                        const l = () => row()[1].get(v);
                        return <td>{l() ? walked(l() as number) : "–"}</td>;
                      }}
                    </For>
                  </tr>
                )}
              </For>
              <tr>
                <th>In a week</th>
                <For each={compared().ids}>
                  {(v) => (
                    <td>
                      {walked(
                        week(
                          Object.entries(store.model().variants[v]?.routines ?? {}),
                          flow.ways().get(v),
                        ),
                      )}
                    </td>
                  )}
                </For>
              </tr>
            </tbody>
          </table>
        </Section>
      </Show>
    </>
  );
}

function RoutineFields(props: {
  id: RoutineId;
  routine: Routine;
  tint: string;
  way: RoutineWay | undefined;
}) {
  const { place, flow } = useContext(SessionContext);
  const edit = useEdit();
  const change = (c: Partial<Routine>, label?: string) =>
    edit.run(changeRoutine, { id: props.id, change: c, ...(label ? { label } : {}) });
  const groups = createMemo(() =>
    allStops(place().variant).map((g) => ({
      ...g,
      stops: g.stops.map((stop) => ({ stop, name: stopName(place().variant, stop) ?? "" })),
    })),
  );
  const flat = () => groups().flatMap((g) => g.stops);
  const adding = () => flow.adding() === props.id;
  const swap = (n: number, by: -1 | 1) => {
    const stops = [...props.routine.stops];
    const [a, b] = [stops[n], stops[n + by]];
    if (!a || !b) return;
    [stops[n], stops[n + by]] = [b, a];
    change({ stops }, "Move stop");
  };
  return (
    <div class={["routine", { adding: adding() }]}>
      <div class="routine-head">
        <input
          type="checkbox"
          aria-label={`Show ${props.routine.name}`}
          data-tip="In the plan and the traffic map"
          checked={!props.routine.hidden}
          onChange={(e) =>
            change(
              { hidden: e.currentTarget.checked ? undefined : true } as Partial<Routine>,
              e.currentTarget.checked ? "Show routine" : "Hide routine",
            )
          }
        />
        <span class={["suite-dot", `suite-${props.tint}`]} aria-hidden="true" />
        <TextField
          label="Routine's name"
          value={props.routine.name}
          onCommit={(name) => change({ name: name.trim() })}
        />
        <button
          type="button"
          class="routine-small"
          aria-label={`Delete ${props.routine.name}`}
          data-tip="Delete"
          onClick={() => {
            if (adding()) flow.setAdding(undefined);
            edit.run(deleteRoutine, { id: props.id });
          }}
        >
          ×
        </button>
      </div>
      <Row label="Times a week">
        <NumberField
          label={`Times a week, ${props.routine.name}`}
          value={props.routine.times}
          min={0}
          max={200}
          onCommit={(times) => change({ times })}
        />
      </Row>
      <ol>
        <For each={props.routine.stops} keyed={false}>
          {(stop, n) => {
            const name = () => stopName(place().variant, stop());
            return (
              <li class={{ gone: !name() }}>
                <span>{name() ?? "Gone from the plan"}</span>
                <Show when={n}>
                  <button
                    type="button"
                    class="routine-small"
                    aria-label={`Move ${name() ?? "stop"} up`}
                    data-tip="Earlier"
                    onClick={() => swap(n, -1)}
                  >
                    ↑
                  </button>
                </Show>
                <button
                  type="button"
                  class="routine-small"
                  aria-label={`Leave out ${name() ?? "stop"}`}
                  data-tip="Leave out"
                  onClick={() =>
                    change(
                      { stops: props.routine.stops.filter((_, i) => i !== n) },
                      "Leave out stop",
                    )
                  }
                >
                  ×
                </button>
              </li>
            );
          }}
        </For>
      </ol>
      <div class="routine-buttons">
        <select
          class="prop-select"
          aria-label={`Add a stop to ${props.routine.name}`}
          onChange={(e) => {
            const stop: Stop | undefined = flat()[Number(e.currentTarget.value)]?.stop;
            e.currentTarget.value = "";
            if (stop) change({ stops: [...props.routine.stops, stop] }, "Add stop");
          }}
        >
          <option value="">Add a stop…</option>
          <For each={groups()}>
            {(g) => (
              <optgroup label={g.group}>
                <For each={g.stops}>
                  {(s) => <option value={String(flat().indexOf(s))}>{s.name}</option>}
                </For>
              </optgroup>
            )}
          </For>
        </select>
        <button
          type="button"
          aria-pressed={adding() ? "true" : "false"}
          class={{ chosen: adding() }}
          data-tip="Click rooms, doors and appliances in the plan, on any level"
          onClick={() => {
            flow.setEnds([]);
            flow.setAdding(adding() ? undefined : props.id);
          }}
        >
          {adding() ? "Done" : "Click stops"}
        </button>
      </div>
      <Show when={props.way && props.routine.stops.length > 1}>
        <p class={["prop-note", { warn: !!props.way?.blocked }]}>
          {props.way?.blocked
            ? "There's no way to walk between some of these"
            : wayText(props.way as RoutineWay)}
        </p>
      </Show>
    </div>
  );
}
