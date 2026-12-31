/** How doors and drawers look: in the home, a room, a run or one cabinet [FIX-02]. */

import { DOOR_NAMES, FRONT_NAMES, takesCrown } from "../../data/cabinets.ts";
import type { CabinetKind, CabinetStyle, DoorLook } from "../../model/types.ts";
import { Check, Choice, Row } from "./fields.tsx";

const SAME = "same";

export function CabinetStyleFields(props: {
  own: CabinetStyle | undefined;
  /** What it is without its own. */
  usual: CabinetStyle;
  /** Whose that is; the home's style has none above it. */
  usualName?: string;
  kind?: CabinetKind;
  onChange: (s: CabinetStyle | undefined) => void;
}) {
  const now = () => props.own ?? props.usual;
  const set = (c: Partial<CabinetStyle>) => props.onChange({ ...now(), ...c });
  const same = () => (props.usualName ? [{ value: SAME, label: props.usualName }] : []);
  const inherits = () => props.usualName && !props.own;
  return (
    <>
      <Row label="Cabinet doors">
        <Choice
          label="Cabinet doors"
          value={inherits() ? SAME : now().door}
          options={[
            ...same(),
            ...Object.entries(DOOR_NAMES).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(v) => (v === SAME ? props.onChange(undefined) : set({ door: v as DoorLook }))}
        />
      </Row>
      {inherits() ? undefined : (
        <>
          <Row label="Fronts" hint="Inset fronts lie in a frame, and overlay fronts cover it">
            <Choice
              label="Fronts"
              value={now().front}
              options={Object.entries(FRONT_NAMES).map(([value, label]) => ({ value, label }))}
              onChange={(front) => set({ front: front as CabinetStyle["front"] })}
            />
          </Row>
          {props.kind && !takesCrown(props.kind) ? undefined : (
            <Row label="" hint="On top of wall and tall cabinets">
              <Check
                label="Crown on the cabinets"
                checked={!!now().crown}
                onChange={(on) => {
                  const { crown: _, ...rest } = now();
                  props.onChange(on ? { ...rest, crown: true } : rest);
                }}
              />
            </Row>
          )}
        </>
      )}
    </>
  );
}
