/** What's on the walls of a room, or on one wall of it [TRIM-04]. */

import { Show } from "solid-js";
import { setCeilingTreatment, setWallTreatment } from "../../commands/treatments.ts";
import { CEILING_TREATMENTS, WALL_TREATMENTS } from "../../data/treatments.ts";
import type {
  BuildingId,
  CeilingTreatment,
  CeilingTreatmentKind,
  LevelId,
  RoomId,
  WallId,
  WallTreatment,
  WallTreatmentKind,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Check, Choice, Row, useEdit } from "./fields.tsx";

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

/** Beams, coffers or a tray [TRIM-05]. */
export function CeilingFields(props: {
  at: { building: BuildingId; level: LevelId; room: RoomId };
  own: CeilingTreatment | undefined;
}) {
  const edit = useEdit();
  const with_ = (c: Partial<CeilingTreatment>) => ({
    ...props.at,
    treatment: { ...(props.own as CeilingTreatment), ...c },
  });
  const options = [
    { value: "none", label: "None" },
    ...Object.entries(CEILING_TREATMENTS).map(([value, { name }]) => ({ value, label: name })),
  ];
  return (
    <>
      <Row label="On the ceiling">
        <Choice
          label="On the ceiling"
          value={props.own?.kind ?? "none"}
          options={options}
          onChange={(value) => {
            if (value === "none") return edit.run(setCeilingTreatment, props.at);
            const kind = value as CeilingTreatmentKind;
            const { depth, spacing } = CEILING_TREATMENTS[kind];
            edit.run(setCeilingTreatment, { ...props.at, treatment: { kind, depth, spacing } });
          }}
        />
      </Row>
      <Show when={props.own}>
        {(t) => (
          <>
            <Row label="Depth" hint="How far it comes down">
              <MeasureInput
                label="Ceiling depth"
                kind="thickness"
                value={t().depth}
                onPreview={(depth) => edit.preview(setCeilingTreatment, with_({ depth }))}
                onCommit={(depth) => edit.run(setCeilingTreatment, with_({ depth }))}
                onCancel={edit.cancel}
              />
            </Row>
            <Row label={CEILING_TREATMENTS[t().kind].spacingName}>
              <MeasureInput
                label="Ceiling spacing"
                kind="opening"
                value={t().spacing}
                onPreview={(spacing) => edit.preview(setCeilingTreatment, with_({ spacing }))}
                onCommit={(spacing) => edit.run(setCeilingTreatment, with_({ spacing }))}
                onCancel={edit.cancel}
              />
            </Row>
            <Show when={t().kind === "beams"}>
              <Row label="">
                <Check
                  label="Along the room"
                  checked={!!t().turned}
                  onChange={(on) => {
                    const { turned: _, ...rest } = t();
                    edit.run(setCeilingTreatment, {
                      ...props.at,
                      treatment: { ...rest, ...(on ? { turned: true } : {}) },
                    });
                  }}
                />
              </Row>
            </Show>
          </>
        )}
      </Show>
    </>
  );
}
