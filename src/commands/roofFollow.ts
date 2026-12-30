/**
 * Roofs go along when the walls under them change (design §5.6, §6.3) [ROOF-07]. The store does
 * this at the end of every command, in the same undo step.
 */

import type { Draft } from "immer";
import { levelGraph } from "../derive/levelGraph.ts";
import { inside, type RegionEdge } from "../derive/regions.ts";
import { regionPolygon, regionsOf, roofPlans } from "../derive/roofs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Building, Design, Level, LevelId, Roof, VariantId } from "../model/types.ts";
import { plain } from "./walls.ts";

export function followRoofs(draft: Draft<Design>, base: Design, variant: VariantId): void {
  const after = draft.variants[variant];
  const before = base.variants[variant];
  if (!after || !before) return;
  for (const [id, was] of Object.entries(before.buildings)) {
    const b = after.buildings[id];
    if (!b || !Object.keys(was.roofs).length) continue;
    const now = plain(b) as Building;
    if (now.levels === was.levels && now.levelOrder === was.levelOrder) continue;
    if (now.levelOrder === was.levelOrder && !changed(was, now)) continue;
    follow(b as Building, now, was);
  }
}

const changed = (was: Building, now: Building) =>
  Object.entries(now.levels).some(([id, l]) => {
    const old = was.levels[id];
    return l.walls !== old?.walls || l.nodes !== old.nodes || l.attic !== old.attic;
  });

function follow(b: Building, now: Building, was: Building): void {
  const plans = roofPlans(was);
  for (const [id, roof] of Object.entries(b.roofs)) {
    const plan = plans.get(id);
    const level = now.levels[roof.level];
    if (!plan || !level || was.roofs[id] !== now.roofs[id]) continue;
    if ("points" in roof.outline) {
      const old = was.levels[roof.level] as Level;
      const points = shifted(plan.edges, old, level);
      if (points) roof.outline = { points };
      continue;
    }
    const seed = roof.outline.seed;
    const next = place(now, was, id, roof, plan.edges);
    if (!next) continue;
    if (next.level !== roof.level) roof.level = next.level;
    const polygon = regionPolygon(next);
    if (!inPolygon([seed.x, seed.y], polygon)) {
      const [x, y] = inside(polygon);
      roof.outline = { seed: { x, y } };
    }
    const moved = rekey(roof, plan.edges, next.edges);
    for (const d of Object.values(b.dormers)) {
      const to = d.roof === id ? moved.get(d.edge) : undefined;
      if (to === undefined) continue;
      // Like an opening, it stays as far from the nearer end as it was.
      const [old, edge] = [plan.edges, next.edges].map((list, i) =>
        list.find((e) => e.keys.includes(i ? to : d.edge)),
      );
      if (old && edge) {
        const by = long(edge) - long(old);
        if (Math.abs(by) > 1e-6 && d.along > long(old) / 2 - 1) d.along += near(d.along, old, by);
      }
      if (to !== d.edge) d.edge = to;
    }
  }
}

const long = (e: RegionEdge) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);

/** One in the middle stays there. */
const near = (along: number, e: RegionEdge, by: number) =>
  Math.abs(along - long(e) / 2) < 1 ? by / 2 : by;

const wallOf = (key: string) => key.split(":")[0] as string;

/** The part of the house that a roof is on now: the one with most of its walls. */
function place(
  now: Building,
  was: Building,
  id: string,
  roof: Roof,
  edges: readonly RegionEdge[],
): { level: LevelId; edges: RegionEdge[] } | undefined {
  const mine = new Set(edges.flatMap((e) => e.keys.map(wallOf)));
  const seed = "seed" in roof.outline ? roof.outline.seed : { x: 0, y: 0 };
  const score = (r: { edges: RegionEdge[] }) =>
    r.edges.filter((e) => e.keys.some((k) => mine.has(wallOf(k)))).length * 2 +
    (inPolygon([seed.x, seed.y], regionPolygon(r)) ? 1 : 0);
  // Its level became an attic, so that it stands on the one below.
  const under = now.levelOrder[now.levelOrder.indexOf(roof.level) - 1];
  if (now.levels[roof.level]?.attic && under) {
    const region = regionsOf(now, under).find((r) => edges.some((e) => alike(e, r.edges)));
    if (region) return { level: under, edges: region.edges };
  }
  const best = regionsOf(now, roof.level)
    .map((r) => ({ level: roof.level, edges: r.edges, score: score(r) }))
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score)[0];
  if (best) return best;
  // A level was put on top: the roof moves up onto it.
  const up = now.levelOrder[now.levelOrder.indexOf(roof.level) + 1] as LevelId;
  if (!now.levels[up] || (was.levels[up] && !was.levels[up].attic)) return undefined;
  const taken = Object.entries(now.roofs).some(([other, r]) => other !== id && r.level === up);
  const region = regionsOf(now, up).find((r) => edges.some((e) => alike(e, r.edges)));
  return region && !taken ? { level: up, edges: region.edges } : undefined;
}

const unit = (e: { a: P2; b: P2 }): P2 => {
  const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
  return [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l];
};

/** An edge in the same line, going the same way, with something in common. */
function alike(e: RegionEdge, edges: readonly RegionEdge[]): RegionEdge | undefined {
  const u = unit(e);
  const along = (p: P2) => p[0] * u[0] + p[1] * u[1];
  return edges.find((f) => {
    const v = unit(f);
    if (u[0] * v[0] + u[1] * v[1] < 0.9999) return false;
    const off = (f.a[0] - e.a[0]) * -u[1] + (f.a[1] - e.a[1]) * u[0];
    const shared = Math.min(along(e.b), along(f.b)) - Math.max(along(e.a), along(f.a));
    return Math.abs(off) < 0.5 && shared > 1;
  });
}

/**
 * Finds every setting its edge again: by its walls, or else by its place. What has none is put
 * aside, for the user to see. Returns where the edges went.
 */
function rekey(roof: Roof, old: readonly RegionEdge[], edges: RegionEdge[]): Map<string, string> {
  const to = new Map<string, string>();
  const find = (e: RegionEdge) =>
    edges.find((f) => f.keys.includes(e.keys[0] as string)) ??
    edges.find((f) => f.keys.some((k) => e.keys.includes(k))) ??
    alike(e, edges);
  const waiting: { key: string; edge: RegionEdge | undefined }[] = [];
  for (const e of old) {
    const f = find(e);
    for (const k of e.keys) {
      if (f) to.set(k, f.keys.includes(k) ? k : (f.keys[0] as string));
      if (roof.edges[k] && !f?.keys.includes(k)) waiting.push({ key: k, edge: f });
    }
  }
  for (const { key, edge } of waiting) {
    const setting = roof.edges[key];
    if (!setting) continue;
    const plainOne = plain(setting);
    delete roof.edges[key];
    if (edge && !edge.keys.some((k) => roof.edges[k])) {
      roof.edges[edge.keys[0] as string] = plainOne;
      continue;
    }
    // Against a taller wall it was as it had to be.
    roof.lost = { ...plain(roof.lost), [key]: plainOne };
  }
  return to;
}

/** How far the wall along an edge moved out, if there is one. */
function wallShift(e: RegionEdge, was: Level, now: Level): number | undefined {
  const u = unit(e);
  const n: P2 = [u[1], -u[0]];
  const off = (p: P2) => p[0] * n[0] + p[1] * n[1];
  const along = (p: P2) => p[0] * u[0] + p[1] * u[1];
  for (const s of levelGraph(was).segments)
    for (const side of ["leftFace", "rightFace"] as const) {
      const [a, b] = s[side];
      if (Math.abs(off(a) - off(e.a)) > 0.5 || Math.abs(off(b) - off(e.a)) > 0.5) continue;
      const [p, q] = [along(a), along(b)];
      const shared = Math.min(along(e.b), Math.max(p, q)) - Math.max(along(e.a), Math.min(p, q));
      if (shared < 12) continue;
      const face = levelGraph(now).segments.find((x) => x.wall === s.wall)?.[side];
      if (face && Math.abs(off(face[0]) - off(face[1])) < 0.5) return off(face[0]) - off(a);
    }
  return undefined;
}

/** A drawn outline's sides stay on their walls, and the side across from one keeps its distance. */
function shifted(
  edges: readonly RegionEdge[],
  was: Level,
  now: Level,
): { x: number; y: number }[] | undefined {
  const own = edges.map((e) => wallShift(e, was, now));
  const by = edges.map((e, i) => {
    if (own[i] !== undefined) return own[i] as number;
    const u = unit(e);
    const j = edges.findIndex((f, k) => {
      const v = unit(f);
      return own[k] !== undefined && u[0] * v[0] + u[1] * v[1] < -0.9999;
    });
    return j < 0 ? 0 : -(own[j] as number);
  });
  if (by.every((d) => Math.abs(d) < 1e-6)) return undefined;
  const lines = edges.map((e, i) => {
    const u = unit(e);
    const n: P2 = [u[1], -u[0]];
    return { n, off: e.a[0] * n[0] + e.a[1] * n[1] + (by[i] as number) };
  });
  const points = lines.map(({ n, off }, i) => {
    const { n: m, off: other } = lines[(i + lines.length - 1) % lines.length] as (typeof lines)[0];
    const d = m[0] * n[1] - m[1] * n[0];
    if (Math.abs(d) < 1e-6) {
      const [x, y] = (edges[i] as RegionEdge).a;
      return { x, y };
    }
    return { x: (other * n[1] - off * m[1]) / d, y: (off * m[0] - other * n[0]) / d };
  });
  // Turned inside out, it stays as it was.
  const straight = points.every((p, i) => {
    const q = points[(i + 1) % points.length] as { x: number; y: number };
    const u = unit(edges[i] as RegionEdge);
    return (q.x - p.x) * u[0] + (q.y - p.y) * u[1] > 1;
  });
  return straight ? points : undefined;
}
