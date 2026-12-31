/** What's on the walls of a room, or on one wall of it [TRIM-04]. */

import { Show } from "solid-js";
import { setWallTreatment } from "../../commands/treatments.ts";
import { WALL_TREATMENTS } from "../../data/treatments.ts";
import type {
  BuildingId,
  LevelId,
  RoomId,
  WallId,
  WallTreatment,
  WallTreatmentKind,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, Row, useEdit } from "./fields.tsx";

const ROOM = "room";

export function TreatmentFields(props: {
  label: string;
  at: { building: BuildingId; level: LevelId; room: RoomId; wall?: WallId };
  own: WallTreatment | undefined;
}) {
  const edit = useEdit();
  const single = () => props.at.wall !== undefined;
  const kind = () => {
    const k = props.own?.kind;
    return k === "none" ? undefined : k;
  };
  const options = () => [
    ...(single() ? [{ value: ROOM, label: "As the room" }] : []),
    { value: "none", label: "None" },
    ...Object.entries(WALL_TREATMENTS).map(([value, { name }]) => ({ value, label: name })),
  ];
  const at = (height: number) => ({
    ...props.at,
    treatment: { kind: kind() as WallTreatmentKind, height },
  });
  return (
    <>
      <Row label={props.label}>
        <Choice
          label={props.label}
          value={props.own?.kind ?? (single() ? ROOM : "none")}
          options={options()}
          onChange={(value) => {
            if (value === ROOM) return edit.run(setWallTreatment, props.at);
            const kind = value as WallTreatment["kind"];
            const height = kind === "none" ? 36 : WALL_TREATMENTS[kind].height;
            edit.run(setWallTreatment, { ...props.at, treatment: { kind, height } });
          }}
        />
      </Row>
      <Show when={kind()}>
        {(k) => (
          <Row label="" hint="Height over the floor">
            <MeasureInput
              label={`${props.label} height`}
              kind="height"
              value={props.own?.height ?? 0}
              limit={{ min: WALL_TREATMENTS[k()].limits[0], max: WALL_TREATMENTS[k()].limits[1] }}
              onPreview={(h) => edit.preview(setWallTreatment, at(h))}
              onCommit={(h) => edit.run(setWallTreatment, at(h))}
              onCancel={edit.cancel}
            />
          </Row>
        )}
      </Show>
    </>
  );
}
