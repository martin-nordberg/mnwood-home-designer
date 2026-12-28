// Copied from Emmenwood Designer, src/ui/dialogs/preferences.tsx at 9e81b76, and changed.
/** Preferences: per browser, apart from the design's own settings. Changes apply at once. */

import { For } from "solid-js";
import type { PrefsStore, ThemeChoice } from "../../app/prefs.ts";

const THEMES: [ThemeChoice, string][] = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["system", "As the computer"],
];

export function PreferencesForm(props: { prefs: PrefsStore }) {
  const p = () => props.prefs.prefs();
  return (
    <div class="prefs-form">
      <h3>Display</h3>
      <label class="pref-row">
        <span>Theme</span>
        <select
          aria-label="Theme"
          onChange={(e) =>
            props.prefs.update((d) => {
              d.theme = e.currentTarget.value as ThemeChoice;
            })
          }
        >
          <For each={THEMES}>
            {([value, label]) => (
              <option value={value} selected={p().theme === value}>
                {label}
              </option>
            )}
          </For>
        </select>
      </label>
      <h3>Pen and mouse</h3>
      <For
        each={
          [
            ["pen", "Pen click tolerance (px)"],
            ["mouse", "Mouse click tolerance (px)"],
          ] as const
        }
      >
        {([key, label]) => (
          <label class="pref-row">
            <span>{label}</span>
            <input
              type="number"
              min="0"
              max="20"
              step="1"
              value={String(p().jitter[key])}
              onChange={(e) => {
                const v = Math.max(0, Math.min(20, Math.round(Number(e.currentTarget.value))));
                if (Number.isFinite(v))
                  props.prefs.update((d) => {
                    d.jitter[key] = v;
                  });
              }}
            />
          </label>
        )}
      </For>
      <label class="pref-row">
        <span>Pen pressure for fine drags</span>
        <input
          type="checkbox"
          checked={p().pressureFine}
          onChange={(e) =>
            props.prefs.update((d) => {
              d.pressureFine = e.currentTarget.checked;
            })
          }
        />
      </label>
      <p class="prefs-note">
        Preferences belong to this browser. A design's own settings are saved in its file.
      </p>
    </div>
  );
}
