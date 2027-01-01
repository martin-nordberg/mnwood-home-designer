/** The day and the time of the shaded look [VIEW-10]. */

import { For, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { formatHour, SUN_DAYS, sunAt } from "../../derive/sun.ts";

/** From before sunrise in summer until after sunset. */
const [FROM, TO] = [4, 22];

export function SunBar() {
  const { ui, place } = useContext(SessionContext);
  const sun = () => ui.sun();
  const up = () => sunAt(sun(), place().variant.site).altitude;
  return (
    <fieldset class="sun-bar" aria-label="Sun">
      <select
        aria-label="Month"
        data-tip="The 21st of this month"
        onChange={(e) => ui.setSun({ ...sun(), day: Number(e.currentTarget.value) })}
      >
        <For each={SUN_DAYS}>
          {([name, day]) => (
            <option value={String(day)} selected={day === sun().day}>
              {name}
            </option>
          )}
        </For>
      </select>
      <input
        type="range"
        aria-label="Time of day"
        aria-valuetext={formatHour(sun().hour)}
        min={FROM}
        max={TO}
        step={0.25}
        value={sun().hour}
        onInput={(e) => ui.setSun({ ...sun(), hour: Number(e.currentTarget.value) })}
      />
      <span class="sun-time">{formatHour(sun().hour)}</span>
      <span class="sun-height">{up() < 0 ? "Sun is down" : `Sun ${Math.round(up())}° high`}</span>
    </fieldset>
  );
}
