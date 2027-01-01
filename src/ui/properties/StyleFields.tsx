/** The style of a house: what goes together, put on all at once [TRIM-03]. */

import { createSignal, For } from "solid-js";
import { applyStyle } from "../../commands/styles.ts";
import { STYLE_PARTS, STYLES, type StylePart } from "../../data/styles.ts";
import { type BuildingId, STYLE_IDS, type StyleId } from "../../model/types.ts";
import { Check, Choice, Row, useEdit } from "./fields.tsx";

const PARTS = Object.keys(STYLE_PARTS) as StylePart[];

export function StyleFields(props: { building: BuildingId; own: StyleId | undefined }) {
  const edit = useEdit();
  const [picked, setPicked] = createSignal<StyleId>();
  const [parts, setParts] = createSignal<readonly StylePart[]>(PARTS.filter((p) => p !== "roof"));
  const style = () => picked() ?? props.own ?? "colonial";
  return (
    <>
      <Row label="Style">
        <Choice
          label="Style"
          value={style()}
          options={STYLE_IDS.map((value) => ({ value, label: STYLES[value].name }))}
          onChange={setPicked}
        />
      </Row>
      <For each={PARTS}>
        {(part) => (
          <Row label="" hint={STYLE_PARTS[part].hint}>
            <Check
              label={STYLE_PARTS[part].name}
              checked={parts().includes(part)}
              onChange={(on) =>
                setParts(PARTS.filter((p) => (p === part ? on : parts().includes(p))))
              }
            />
          </Row>
        )}
      </For>
      <Row label="" hint="Everything can be changed afterwards, or undone">
        <button
          type="button"
          class="prop-button"
          disabled={!parts().length}
          onClick={() =>
            edit.run(applyStyle, { building: props.building, style: style(), parts: parts() })
          }
        >
          Apply style
        </button>
      </Row>
    </>
  );
}
