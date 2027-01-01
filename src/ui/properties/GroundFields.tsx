/** The ground around a building [SITE-08]. */

import { For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { setGround } from "../../commands/structure.ts";
import { groundOf } from "../../derive/ground.ts";
import { floorHeights } from "../../model/levels.ts";
import { type BuildingId, GROUND_SIDES, type GroundSide } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, Row, useEdit } from "./fields.tsx";

const NAMES: Record<GroundSide, string> = {
  front: "Front",
  right: "Right",
  back: "Back",
  left: "Left",
};
const FLAT = { front: 0, right: 0, back: 0, left: 0 } as const;

export function GroundFields(props: { id: BuildingId }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const building = () => place().variant.buildings[props.id];
  const ground = () => building()?.ground ?? FLAT;
  const above = () => (building()?.place.floorZ ?? 0) - groundOf(place().variant);
  const change = (side: GroundSide, value: number | "slope") => ({
    id: props.id,
    ground: { ...ground(), [side]: value },
  });
  /** The basement's floor, over the ground. */
  const cellar = () => {
    const b = building();
    const first = b?.levelOrder[0];
    const floor = b && first !== undefined ? (floorHeights(b).get(first) ?? 0) : 0;
    return floor < 0 ? Math.round(above() + floor - 1) : undefined;
  };
  return (
    <>
      <h3>Ground</h3>
      <Row label="First floor" hint="How far it is above the ground before the house">
        <MeasureInput
          label="First floor above the ground"
          kind="height"
          signed
          limit={{ min: -24, max: 120 }}
          value={above()}
          onPreview={(v) => edit.preview(setGround, { id: props.id, above: v })}
          onCommit={(v) => edit.run(setGround, { id: props.id, above: v })}
          onCancel={edit.cancel}
        />
      </Row>
      <For each={GROUND_SIDES}>
        {(side) => (
          <>
            <Row
              label={NAMES[side]}
              hint="Level, or sloping from one neighboring side to the other"
            >
              <Choice
                label={`Ground at the ${side}`}
                value={ground()[side] === "slope" ? "slope" : "level"}
                options={[
                  { value: "level", label: "Level" },
                  { value: "slope", label: "Slopes" },
                ]}
                onChange={(v) => edit.run(setGround, change(side, v === "slope" ? "slope" : 0))}
              />
            </Row>
            <Show when={ground()[side] !== "slope"}>
              <Row label="" hint="Above the ground of the site; lower is negative">
                <MeasureInput
                  label={`Height of the ground at the ${side}`}
                  kind="height"
                  signed
                  slider={false}
                  value={ground()[side] as number}
                  onPreview={(v) => edit.preview(setGround, change(side, v))}
                  onCommit={(v) => edit.run(setGround, change(side, v))}
                  onCancel={edit.cancel}
                />
              </Row>
            </Show>
          </>
        )}
      </For>
      <Show when={cellar()}>
        {(z) => (
          <Row label="">
            <button
              type="button"
              class="prop-button"
              data-tip="The ground goes down to the basement's floor at the back, and slopes at the sides"
              onClick={() =>
                edit.run(setGround, {
                  id: props.id,
                  ground: { front: 0, right: "slope", back: z(), left: "slope" },
                })
              }
            >
              Walk out at the back
            </button>
          </Row>
        )}
      </Show>
    </>
  );
}
