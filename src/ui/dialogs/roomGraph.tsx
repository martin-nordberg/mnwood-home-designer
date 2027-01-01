/** The room graph: bubbles in rows by how deep they lie in the house [FLOW-05]. */

import { createMemo, For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import { type Bubble, bubbleGraph } from "../../derive/bubbles.ts";
import { privacyOf } from "../../derive/privacy.ts";

const TINTS = { public: "blue", private: "rose", service: "gold" } as const;

/** Lines along a row bend over what's between. */
function lineOf(a: Bubble, b: Bubble): string {
  if (a.y !== b.y) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  const up = Math.min(54, 10 + Math.abs(a.x - b.x) * 0.22);
  return `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${a.y - Math.max(a.r, b.r) - up} ${b.x} ${b.y}`;
}

/** A name in at most two lines. */
function linesOf(name: string, r: number): string[] {
  const words = name.split(" ");
  if (name.length * 6.4 < 2 * r - 8 || words.length < 2) return [name];
  let best = [name];
  let least = name.length;
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const long = Math.max(...two.map((t) => t.length));
    if (long < least) [best, least] = [two, long];
  }
  return best;
}

function Graph(props: { session: Session; building: string }) {
  const { place, dialogs, selection, ui } = props.session;
  const g = createMemo(() => bubbleGraph(place().variant, props.building));
  const levels = () => place().variant.buildings[props.building]?.levels ?? {};
  const several = () => Object.keys(levels()).length > 1;
  const go = (b: Bubble) => {
    ui.choose(props.building, b.level);
    selection.set([{ kind: "room", building: props.building, level: b.level, id: b.id }]);
    dialogs.answer("done");
  };
  return (
    <div class="bubbles">
      <Show when={g().bubbles.length} fallback={<p class="prop-empty">Draw some rooms first.</p>}>
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: the dialog has the title, and one here would be a browser tooltip */}
        <svg
          viewBox={`0 0 ${g().width} ${g().height}`}
          style={{ width: `${g().width}px` }}
          class="bubble-graph"
        >
          <For each={g().rows}>
            {(r) => (
              <text class="bubble-row" x="8" y={r.y} dy="0.35em">
                {r.name}
              </text>
            )}
          </For>
          <For each={g().links}>
            {(l) => (
              <path
                class={["bubble-link", l.through]}
                d={lineOf(l.a, l.b)}
                stroke-width={String(1.5 + l.n)}
              />
            )}
          </For>
          <For each={g().bubbles}>
            {(b) => {
              const lines = linesOf(b.room.name, b.r);
              const level = levels()[b.level]?.name;
              return (
                // biome-ignore lint/a11y/useSemanticElements: a button can't be in a drawing
                <g
                  class={["bubble", `suite-${TINTS[privacyOf(b.room)]}`]}
                  role="button"
                  tabindex="0"
                  aria-label={several() ? `${b.room.name}, ${level}` : b.room.name}
                  data-tip={several() ? level : undefined}
                  onClick={() => go(b)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") go(b);
                  }}
                >
                  <circle cx={b.x} cy={b.y} r={b.r} />
                  <For each={lines}>
                    {(t, i) => (
                      <text x={b.x} y={b.y} dy={`${(i() - (lines.length - 1) / 2) * 1.1 + 0.35}em`}>
                        {t}
                      </text>
                    )}
                  </For>
                </g>
              );
            }}
          </For>
        </svg>
      </Show>
      <p class="bubble-legend">
        <span class="suite-dot suite-blue" /> Public <span class="suite-dot suite-rose" /> Private{" "}
        <span class="suite-dot suite-gold" /> Service. Dashed: stairs. Click a room to go to it.
      </p>
    </div>
  );
}

export function openRoomGraph(session: Session): void {
  const building = session.place().buildingId ?? session.place().variant.buildingOrder[0];
  if (!building) return;
  void session.dialogs.ask({
    title: "Room graph",
    message: "How rooms hang together, and how deep each lies from the front door.",
    wide: true,
    body: () => <Graph session={session} building={building} />,
    buttons: [{ label: "Done", value: "done", primary: true }],
    dismissValue: "done",
  });
}
