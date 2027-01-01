/**
 * The "McMansion" hints [HINT-03], tongue in cheek and off at first: what makes the front of a
 * house look put together from several others.
 */

import { GRILLE_NAMES, HEAD_NAMES } from "../data/openingStyles.ts";
import { isWindow, openingKind } from "../data/openings.ts";
import { outward } from "../derive/openings.ts";
import { outsideCasing, shutterWidth } from "../derive/outsideTrim.ts";
import { platformPlans } from "../derive/platforms.ts";
import { frontDoor } from "../derive/privacy.ts";
import { roofPlans } from "../derive/roofs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { Building, BuildingId, Level, Opening, Variant } from "../model/types.ts";
import type { Hint, HintItem, HintRule } from "./hint.ts";

/** More gables than this on the front are too many. A row of dormers counts as one. */
const PEAKS = 3;
/** So many kinds of windows go together on a front. */
const LOOKS = 2;
/** How many times as high as wide a column may be. A plain post may be thinner. */
const SLENDER = { column: 14, post: 20 };

interface Front {
  building: BuildingId;
  b: Building;
  faces: (out: P2) => boolean;
}

/** The houses, each with the side its front door is on. */
function fronts(v: Variant): Front[] {
  const door = frontDoor(v);
  return v.buildingOrder.flatMap((building) => {
    const b = v.buildings[building];
    if (b?.kind !== "house") return [];
    const level = door?.building === building ? b.levels[door.level] : undefined;
    const o = door && level?.openings[door.id];
    const to = (level && o && outward(level, o)) || ([0, -1] as P2);
    return [{ building, b, faces: (out) => out[0] * to[0] + out[1] * to[1] > 0.7 }];
  });
}

function peakHints({ building, b, faces }: Front): Hint[] {
  const items: HintItem[] = [];
  let n = 0;
  for (const [id, plan] of roofPlans(b)) {
    const gables = plan.edges.filter(({ spec, a, b: q }) => {
      const l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
      return spec.kind === "gable" && faces([(q[1] - a[1]) / l, (a[0] - q[0]) / l]);
    }).length;
    const row = plan.dormers.some(
      (d) => d.dormer.type === "gable" && faces([-d.w[0], -d.w[1]] as P2),
    );
    const more = gables + (row ? 1 : 0);
    if (!more) continue;
    n += more;
    items.push({ kind: "roof", building, level: plan.level, id });
  }
  return n > PEAKS
    ? [{ kind: "mcmansion", about: "peaks", message: `${n} gables on the front compete`, items }]
    : [];
}

type Found = { o: Opening; id: string; level: string; l: Level };

const windowsOn = ({ b, faces }: Front): Found[] =>
  b.levelOrder.flatMap((level) => {
    const l = b.levels[level];
    if (!l) return [];
    return Object.entries(l.openings).flatMap(([id, o]) => {
      const out = isWindow(o.type) ? outward(l, o) : undefined;
      return out && faces(out) ? [{ o, id, level, l }] : [];
    });
  });

const lookOf = (o: Pick<Opening, "type" | "grille" | "head">): string =>
  [
    openingKind(o.type)
      .name.replace(/ window$/, "")
      .toLowerCase(),
    o.grille && GRILLE_NAMES[o.grille].toLowerCase(),
    o.head && HEAD_NAMES[o.head].toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");

function windowHints(f: Front, found: Found[]): Hint[] {
  const looks = new Map<string, Found[]>();
  for (const w of found) looks.set(lookOf(w.o), [...(looks.get(lookOf(w.o)) ?? []), w]);
  if (looks.size <= LOOKS) return [];
  const some = [...looks].sort((a, b) => b[1].length - a[1].length);
  return [
    {
      kind: "mcmansion",
      about: "windows",
      message: `${looks.size} kinds of windows on the front: ${some.map(([k]) => k).join("; ")}`,
      // Those that don't go with the most usual ones.
      items: some
        .slice(1)
        .flatMap(([, all]) =>
          all.map(
            ({ id, level }) => ({ kind: "opening", building: f.building, level, id }) as const,
          ),
        ),
    },
  ];
}

/** Real shutters close. Ours are never too narrow, so windows without room for them have none. */
function shutterHints(f: Front, found: Found[]): Hint[] {
  const t = f.b.outside ?? {};
  const casing = outsideCasing(t);
  const wanted = found.filter(({ o }) => (o.shutters ?? t.shutters ?? "none") !== "none");
  const without = wanted.filter(({ l, o }) => !shutterWidth(l, o, casing));
  if (!without.length || without.length === wanted.length) return [];
  const n = without.length;
  return [
    {
      kind: "mcmansion",
      about: "shutters",
      message: `${n} ${n === 1 ? "window" : "windows"} on the front ${n === 1 ? "has" : "have"} no room for shutters that could cover ${n === 1 ? "it" : "them"}, beside others with shutters`,
      items: without.map(({ id, level }) => ({ kind: "opening", building: f.building, level, id })),
    },
  ];
}

function columnHints({ building, b }: Front): Hint[] {
  return [...platformPlans(b)].flatMap(([id, { platform, columns }]) => {
    const { columns: c } = platform;
    if (!c || !columns.length) return [];
    const tall = Math.max(...columns.map(({ top }) => top - platform.z));
    if (tall / c.width <= SLENDER[c.style === "post" ? "post" : "column"]) return [];
    return [
      {
        kind: "mcmansion" as const,
        about: "columns",
        message: `${platform.name}: columns ${formatAbout(tall)} high and only ${formatAbout(c.width)} wide look like sticks`,
        items: [{ kind: "platform" as const, building, level: platform.level, id }],
      },
    ];
  });
}

export const mcmansionHints: HintRule = (v) =>
  fronts(v).flatMap((f) => {
    const found = windowsOn(f);
    return [
      ...peakHints(f),
      ...windowHints(f, found),
      ...shutterHints(f, found),
      ...columnHints(f),
    ];
  });
