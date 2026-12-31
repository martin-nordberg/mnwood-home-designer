/** Baseboards, casings and crown: of the home, or of a room that differs [TRIM-01]. */

import { For, Show } from "solid-js";
import { setTrim } from "../../commands/trim.ts";
import { PROFILES, TRIM_DEFAULT, TRIM_LIMITS, TRIM_NAMES } from "../../data/profiles.ts";
import {
  type BuildingId,
  type LevelId,
  type RoomId,
  TRIM_PARTS,
  type TrimPart,
  type TrimSet,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, Row, useEdit } from "./fields.tsx";

const HOME = "home";

export function TrimFields(props: {
  building: BuildingId;
  room?: { level: LevelId; id: RoomId };
  own: TrimSet | undefined;
  /** Of the home, if this is a room's. */
  home?: TrimSet | undefined;
}) {
  const edit = useEdit();
  const usual = (part: TrimPart) => props.home?.[part] ?? TRIM_DEFAULT[part];
  const now = (part: TrimPart) => props.own?.[part] ?? usual(part);
  const options = (part: TrimPart) => [
    ...(props.room ? [{ value: HOME, label: "As the home" }] : []),
    { value: "none", label: "None" },
    ...Object.entries(PROFILES[part]).map(([value, p]) => ({ value, label: p.name })),
  ];
  const set = (part: TrimPart, choice: { profile: string; size: number } | undefined) => ({
    building: props.building,
    ...(props.room ? { room: props.room } : {}),
    part,
    ...(choice ? { choice } : {}),
  });
  return (
    <For each={TRIM_PARTS}>
      {(part) => (
        <>
          <Row label={TRIM_NAMES[part]}>
            <Choice
              label={TRIM_NAMES[part]}
              value={props.room && !props.own?.[part] ? HOME : now(part).profile}
              options={options(part)}
              onChange={(profile) =>
                edit.run(
                  setTrim,
                  set(part, profile === HOME ? undefined : { profile, size: now(part).size }),
                )
              }
            />
          </Row>
          <Show when={(!props.room || props.own?.[part]) && now(part).profile !== "none"}>
            <Row label="" hint="How high, or for casings how wide">
              <MeasureInput
                label={`${TRIM_NAMES[part]} size`}
                kind="thickness"
                value={now(part).size}
                limit={{ min: TRIM_LIMITS[part][0], max: TRIM_LIMITS[part][1] }}
                onPreview={(size) =>
                  edit.preview(setTrim, set(part, { profile: now(part).profile, size }))
                }
                onCommit={(size) =>
                  edit.run(setTrim, set(part, { profile: now(part).profile, size }))
                }
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
        </>
      )}
    </For>
  );
}
