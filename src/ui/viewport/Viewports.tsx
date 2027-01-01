// Copied from Emmenwood Designer, src/ui/viewport/Viewports.tsx at 9e81b76, and changed.
/**
 * The drawing area: one canvas with one, two or four viewports. Each viewport's view cube picks
 * its view (right click for its menu). The active one, last pressed or pointed at, takes the
 * View menu and keys.
 */

import { createEffect, createSignal, For, onSettled, Show, useContext } from "solid-js";
import { Box3, Quaternion, Vector3 } from "three";
import { VIEWS } from "../../app/actions.ts";
import { ActionsContext } from "../../app/context.ts";
import { type Aim, widened } from "../../app/painting.ts";
import { restoreView } from "../../app/savedViews.ts";
import { type SelItem, selKey } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import type { ContextItem } from "../../app/ui.ts";
import { EYE, type WalkKey } from "../../app/walker.ts";
import { cutBefore, wallNow } from "../../app/wallView.ts";
import { isWindow } from "../../data/openings.ts";
import { sideRight } from "../../derive/dimensions.ts";
import { lookOf } from "../../derive/finishes.ts";
import { groundAt, groundOf, landOf, sunken } from "../../derive/ground.ts";
import { levelGraph } from "../../derive/levelGraph.ts";
import { intoSection, toSite } from "../../derive/section.ts";
import { siteBox, siteOutlines } from "../../derive/site.ts";
import { sunAt } from "../../derive/sun.ts";
import { attachNavigation } from "../../input/navigation.ts";
import { PIE_ITEMS, pieSector, pressureScale } from "../../input/pie.ts";
import { floorHeights } from "../../model/levels.ts";
import type { Building, ViewLook } from "../../model/types.ts";
import { linesOf } from "../../outputs/linesOf.ts";
import { savePictures } from "../../persistence/savePicture.ts";
import { PlanShapes } from "../../plan/PlanDrawing.tsx";
import { itemPoints, type PlanItem, pickPlan, stairParts } from "../../plan/pick.ts";
import { canvasPicture, svgPicture } from "../../plan/picture.tsx";
import { levelPrimitives } from "../../plan/primitives.ts";
import { pickSite, sitePrims } from "../../plan/sitePlan.ts";
import { tracingCorners } from "../../plan/tracing.ts";
import { Figure } from "../../render/figure.ts";
import { House, type HouseItem, surfaceAt } from "../../render/house.ts";
import { type Projection, sameProjection, snapshot } from "../../render/projection.ts";
import { EMPTY_BOUNDS, inPerspective, Renderer, type Viewport } from "../../render/renderer.ts";
import { workerMaker } from "../../render/solidSource.ts";
import {
  type FixedView,
  isElevation,
  VIEW_DISTANCES,
  VIEW_LABELS,
  type ViewKind,
  viewBasis,
} from "../../render/views.ts";
import type { FacePointer, FaceView } from "../../tools/facade.ts";
import {
  headroomHere,
  pickOptions,
  roofsHere,
  stairsHere,
  visibleDims,
} from "../../tools/shared.ts";
import type { ToolPointer } from "../../tools/tool.ts";
import { type FaceWall, unitOver } from "../../tools/wallItems.ts";
import { ComparePlan } from "./ComparePlan.tsx";
import { FacadeView, RIM } from "./FacadeView.tsx";
import { PlanView } from "./PlanView.tsx";
import { SiteView } from "./SiteView.tsx";
import { SunBar } from "./SunBar.tsx";
import { ViewCube } from "./ViewCube.tsx";
import { WalkMap } from "./WalkMap.tsx";
import { WallBar } from "./WallBar.tsx";

type PickableView = FixedView;

interface ViewInfo {
  id: number;
  kind: ViewKind;
  rect: Viewport["rect"];
  perspective: boolean;
}

/** The elevations: what's to the right in each, in the building's coordinates. */
const SIDES: Partial<Record<ViewKind, FaceView>> = {
  front: { right: sideRight.front },
  back: { right: sideRight.back },
  left: { right: sideRight.left },
  right: { right: sideRight.right },
};

/** How near a click has to be to a wall, in CSS px [INPUT-02]. */
const PICK_PX = 5;
/** A pen pressed less than this moves in finer steps [INPUT-03]. */
const LIGHT_PRESSURE = 0.35;
/** Where the keys are on any keyboard, whatever's printed on them. */
const WALK_KEYS: Record<string, WalkKey> = {
  KeyW: "ahead",
  ArrowUp: "ahead",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
  ShiftLeft: "fast",
  ShiftRight: "fast",
};

/** Room round a plan for its dimensions, in CSS px. */
const PLAN_MARGIN = 70;

export function Viewports() {
  const session = useContext(SessionContext);
  const { prefs, store, ui, selection, place, tools, walker } = session;
  const actions = useContext(ActionsContext);
  const [views, setViews] = createSignal<ViewInfo[]>([]);
  const [active, setActive] = createSignal(0);
  const [projections, setProjections] = createSignal<Projection[]>([], { ownedWrite: true });
  const [live, setLive] = createSignal<{ r: Renderer; house: House; figure: Figure } | undefined>(
    undefined,
    {
      ownedWrite: true,
    },
  );
  /** The viewport one walks in. */
  const [walkIn, setWalkIn] = createSignal<number | undefined>(undefined, { ownedWrite: true });
  /** What the elevation in a view is of. */
  const faceOf = (kind: ViewKind): FaceView | undefined => {
    if (kind !== "wall") return SIDES[kind];
    const wall = wallNow(place().variant, ui.wall());
    return wall && { right: wall.view.line.u, wall };
  };
  /** The view of another variant, which is only to look at [FILE-11]. */
  const comparing = (v: { id: number; kind: ViewKind }) =>
    v.id === 1 && v.kind === "plan" && ui.compare() !== undefined && !place().site;
  let container: HTMLDivElement | undefined;
  let canvas: HTMLCanvasElement | undefined;

  /** The active viewport, without the signal's delay. */
  let activeView = 0;
  /** Keeps the view of a wall square to it as the house changes. */
  let followWall: (() => void) | undefined;
  let walks: { begin(): void; end(): void } | undefined;

  const jitterFor = (pointerType: string) =>
    pointerType === "pen" ? prefs.current().jitter.pen : prefs.current().jitter.mouse;

  onSettled(() => {
    if (!container || !canvas) return;
    const r = new Renderer(canvas, container, { layout: prefs.current().layout.viewports });
    const house = new House(
      workerMaker((e) => {
        console.error(e);
        ui.notify("The 3-D view couldn't start. The plan still works.", "error");
      }),
      () => r.requestRender(),
    );
    house.sync(place().variant);
    const figure = new Figure();
    r.world.add(house.group, figure.group);
    const orEmpty = (box: Box3) => (box.isEmpty() ? EMPTY_BOUNDS.clone() : box);
    // Measured once per variant: every frame's camera asks for it.
    let boundsFor: unknown;
    let bounds = EMPTY_BOUNDS.clone();
    r.bounds = () => {
      if (boundsFor !== place().variant) {
        boundsFor = place().variant;
        house.sync(place().variant);
        bounds = orEmpty(house.bounds());
        const v = place().variant;
        r.setGround(house.bounds().isEmpty() ? 0 : groundOf(v) - 6, sunken(v));
      }
      return bounds.clone();
    };
    r.sideBounds = () => {
      const { buildingId } = place();
      if (!ui.oneBuilding()) return r.bounds();
      return orEmpty(house.bounds((i) => i.kind !== "feature" && i.building === buildingId));
    };
    const wallCut = ({ ref, view }: FaceWall) =>
      cutBefore(place().variant.buildings[ref.building] as Building, view);
    /** The corners of what shows of the wall that's seen from inside. */
    const wallCorners = (wall: FaceWall): Vector3[] => {
      const { line, x, z } = wall.view;
      const at = (place().variant.buildings[wall.ref.building] as Building).place;
      return x.flatMap((along) => {
        const p = toSite(at, [line.at[0] + line.u[0] * along, line.at[1] + line.u[1] * along]);
        return z.map((up) => new Vector3(p[0], p[1], at.floorZ + wall.floor + up));
      });
    };
    r.wallBounds = () => {
      const wall = wallNow(place().variant, ui.wall());
      return wall ? new Box3().setFromPoints(wallCorners(wall)) : r.bounds();
    };
    /** Which way one looks at it, in the world. */
    const wallLook = ({ ref, view }: FaceWall) => {
      const b = place().variant.buildings[ref.building] as Building;
      const { a, b: c } = wallCut({ ref, view } as FaceWall);
      return b && new Vector3(-(c[1] - a[1]), c[0] - a[0], 0).normalize();
    };
    followWall = () => {
      const vps = r.getViewports().filter((v) => v.kind === "wall");
      if (!vps.length) return;
      const wall = wallNow(place().variant, ui.wall());
      for (const vp of vps) wall ? r.setWall(vp, wallLook(wall), false) : r.setView(vp, "iso");
    };
    const beginWall = (vp: Viewport) => {
      const wall = wallNow(place().variant, ui.wall());
      if (wall) r.setWall(vp, wallLook(wall));
    };
    /** What a view shows of the house. */
    /** While a picture is made that doesn't look as the screen does. */
    let posing: ViewLook | undefined;
    const cut = (vp: Viewport) => {
      figure.face(r.basisOf(vp).dir);
      if (posing) return house.cut({ whole: true, look: posing, dots: r.dots(vp) });
      // A wall from inside its room is a drawing, without the sun.
      const look = ui.look() === "shaded" && vp.kind === "wall" ? "clean" : ui.look();
      const drawn = { look, dots: r.dots(vp) };
      if (vp.eye) return house.cut({ whole: true, ...drawn });
      const wall = vp.kind === "wall" ? wallNow(place().variant, ui.wall()) : undefined;
      if (wall)
        return house.cut({
          only: wall.ref.building,
          level: wall.ref.level,
          section: wallCut(wall),
          ...drawn,
        });
      const { building, buildingId, levelId } = place();
      const side = isElevation(vp.kind);
      const { above, walls } = ui.dollhouse();
      const d = r.basisOf(vp).dir;
      const inside = vp.kind === "iso" || vp.kind === "free";
      const order = building?.levelOrder ?? [];
      const section = ui.section();
      house.cut({
        ...(side && ui.oneBuilding() && buildingId ? { only: buildingId } : {}),
        ...(inside && above && buildingId && levelId
          ? {
              under: {
                building: buildingId,
                levels: new Set(order.slice(0, order.indexOf(levelId) + 1)),
                top: levelId,
              },
            }
          : {}),
        ...(section.on && section.line ? { section: section.line } : {}),
        ...(inside && walls ? { facing: [-d.x, -d.y] as const } : {}),
        ...drawn,
      });
    };
    const offViewport = r.onViewport((vp) => {
      cut(vp);
      const shaded = (posing ?? ui.look()) === "shaded" && vp.kind !== "wall";
      house.daylight.sky.visible = shaded;
      if (shaded) house.shade(r.renderer);
    });
    r.scene.add(house.daylight.sky);
    r.planBounds = () => {
      const box = new Box3();
      if (place().site) {
        const [x0, y0, x1, y1] = siteBox(place().variant) ?? [0, 0, 480, 360];
        return box.setFromArray([x0, y0, 0, x1, y1, 0]);
      }
      const level = place().level;
      for (const s of level ? levelGraph(level).segments : [])
        for (const [x, y] of [s.from, s.to, ...s.polygon]) box.expandByPoint(new Vector3(x, y, 0));
      // Before there are walls, the picture to draw over.
      const t = level?.tracing;
      const asset = t && session.store.current().assets[t.asset];
      if (box.isEmpty() && t && asset)
        for (const [x, y] of tracingCorners(t, asset)) box.expandByPoint(new Vector3(x, y, 0));
      return orEmpty(box);
    };
    r.fitPad = (vp) => (vp.kind === "plan" ? PLAN_MARGIN : 0);
    /** The same in the plan, for what's on the level shown. */
    const planSelection = () => {
      const box = new Box3();
      const { level, levelId, buildingId } = place();
      for (const s of selection.items()) {
        if (s.kind === "building" && place().site) {
          const b = place().variant.buildings[s.building];
          for (const [x, y] of b ? siteOutlines(b).flat() : [])
            box.expandByPoint(new Vector3(x, y, 0));
          continue;
        }
        if ((s.kind === "roof" || s.kind === "roofEdge") && s.building === buildingId) {
          const plan = roofsHere(session).roofs.find((r) => r.id === s.id.split("/")[0]);
          for (const e of plan?.edges ?? []) box.expandByPoint(new Vector3(e.a[0], e.a[1], 0));
          continue;
        }
        if (
          (s.kind === "dormer" || s.kind === "chimney" || s.kind === "platform") &&
          s.building === buildingId
        ) {
          const { roofs, chimneys, platforms } = roofsHere(session);
          const all: { id: string; outline: readonly (readonly [number, number])[] }[] =
            s.kind === "dormer"
              ? roofs.flatMap((r) => r.dormers)
              : s.kind === "chimney"
                ? chimneys
                : platforms;
          for (const [x, y] of all.find((o) => o.id === s.id)?.outline ?? [])
            box.expandByPoint(new Vector3(x, y, 0));
          continue;
        }
        if (s.kind === "stair" && s.building === buildingId) {
          const { stairs = [], wells = [] } = stairsHere(session);
          const plan = [...stairs, ...wells].find((x) => x.id === s.id);
          for (const [x, y] of plan ? stairParts(plan, levelId).flat() : [])
            box.expandByPoint(new Vector3(x, y, 0));
          continue;
        }
        if (!level || !("level" in s) || s.level !== levelId || s.building !== buildingId) continue;
        const asset = level.tracing && session.store.current().assets[level.tracing.asset];
        const points =
          s.kind === "tracing"
            ? level.tracing && asset
              ? tracingCorners(level.tracing, asset)
              : []
            : "id" in s
              ? itemPoints(level, s as PlanItem, visibleDims(session, level))
              : [];
        for (const [x, y] of points) box.expandByPoint(new Vector3(x, y, 0));
      }
      return box.isEmpty() ? r.planBounds() : box;
    };
    /** Around the selected things, or everything. */
    const selectionBox = () => {
      const items = selection.items();
      const inside = (w: HouseItem) =>
        items.some((s) => {
          if (s.kind === "site" || !("building" in w)) return false;
          if (s.kind === "feature") return false;
          if (s.building !== w.building) return false;
          if (s.kind === "building") return true;
          return (
            s.level === w.level &&
            (s.kind === "level" || (s.kind === w.kind && "id" in s && s.id === w.id))
          );
        });
      const box = house.bounds(inside);
      return box.isEmpty() ? r.bounds() : box;
    };
    const pick = (x: number, y: number): SelItem | undefined => {
      const vp = r.viewportAt(x, y);
      if (!vp || comparing(vp)) return undefined;
      if (vp.kind === "plan") {
        const { level, levelId, buildingId } = place();
        const p = r.worldAt(vp, x, y);
        const { unitsPerPx } = r.frameOf(vp);
        if (place().site) return pickSite(place().variant, [p.x, p.y], PICK_PX * unitsPerPx);
        if (!level || !levelId || !buildingId) return undefined;
        const item = pickPlan(
          level,
          [p.x, p.y],
          PICK_PX * unitsPerPx,
          pickOptions(session, level, unitsPerPx),
        );
        return item && { building: buildingId, level: levelId, ...item };
      }
      return hitAt(vp, x, y)?.object.userData.item;
    };
    const inRoom = (vp: Viewport, wall: FaceWall, x: number, y: number) => {
      const all = wallCorners(wall).map((p) => r.toScreen(vp, p));
      const within = (v: number, of: number[]) => v >= Math.min(...of) && v <= Math.max(...of);
      return (
        within(
          x,
          all.map((p) => p.x),
        ) &&
        within(
          y,
          all.map((p) => p.y),
        )
      );
    };
    /** The first thing that isn't cut away. Paint goes through glass. */
    const hitAt = (vp: Viewport, x: number, y: number, glass = true) => {
      cut(vp);
      const wall = vp.kind === "wall" ? wallNow(place().variant, ui.wall()) : undefined;
      const { line, on } = wall ? { line: wallCut(wall), on: true } : ui.section();
      if (wall && !inRoom(vp, wall, x, y)) return undefined;
      const hits = r.raycast(x, y, house.meshes())?.hits ?? [];
      return hits.find(
        ({ point, object }) =>
          (glass || !object.userData.piece?.glass) &&
          (vp.eye || !on || !line || intoSection(line, [point.x, point.y]) >= 0),
      );
    };

    // ---- Painting [COLOR-08]
    const { painter } = session;
    const paints = (vp: Viewport | undefined): vp is Viewport =>
      ui.tool() === "paint" && !!vp && vp.kind !== "plan";
    const aimAt = (vp: Viewport, x: number, y: number) => {
      const hit = hitAt(vp, x, y, false);
      return hit && surfaceAt(hit);
    };
    const reachOf = (e: MouseEvent, aim: Aim) =>
      e.ctrlKey || e.metaKey ? "surface" : e.shiftKey ? widened(ui.reach(), aim) : ui.reach();
    const showPaint = (vp: Viewport | undefined, x: number, y: number, e?: MouseEvent) => {
      const aim = paints(vp) ? aimAt(vp, x, y) : undefined;
      const trial = aim && e && painter.trial(aim, reachOf(e, aim));
      house.tryOut(trial);
      ui.setPaintTarget(trial?.target);
      r.requestRender();
    };
    const paintAt = (vp: Viewport, x: number, y: number, e: MouseEvent) => {
      const aim = aimAt(vp, x, y);
      if (aim) painter.click(aim, reachOf(e, aim));
    };

    /** The figure, if nothing stands before it [FIX-08]. */
    const onFigure = (vp: Viewport, x: number, y: number) => {
      if (!ui.figure() || vp.kind === "plan") return false;
      const wall = hitAt(vp, x, y)?.distance ?? Number.POSITIVE_INFINITY;
      const hit = r.raycast(x, y, [figure.mesh])?.hits[0];
      return !!hit && hit.distance < wall;
    };
    const dragFigure = (vp: Viewport, x: number, y: number) => {
      const from = ui.figure();
      if (!from) return;
      if (isElevation(vp.kind) || vp.kind === "wall") {
        const { right } = r.basisOf(vp);
        const p = r.worldAt(vp, x, y);
        const by = (p.x - from[0]) * right.x + (p.y - from[1]) * right.y;
        ui.setFigure([from[0] + right.x * by, from[1] + right.y * by, from[2]]);
        return;
      }
      // Onto the floor or the ground that's under the pointer.
      const hit = hitAt(vp, x, y);
      const up = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld).z ?? 0;
      if (hit && up > 0.9) return ui.setFigure([hit.point.x, hit.point.y, hit.point.z]);
      if (hit) return;
      const [p, d] = [r.worldAt(vp, x, y), r.rayDir(vp, x, y)];
      const z = groundAt(place().variant, [from[0], from[1]]);
      if (Math.abs(d.z) < 0.02) return;
      p.addScaledVector(d, (z - p.z) / d.z);
      ui.setFigure([p.x, p.y, z]);
    };

    // ---- Walking [VIEW-06, VIEW-12]
    /** The viewport one walks in, and how it was before. */
    let walking: { vp: Viewport; before: ReturnType<Renderer["cameraOf"]> } | undefined;
    const showEye = () => {
      const at = walker.at();
      if (!walking || !at) return;
      r.setEye(walking.vp, { at: new Vector3(at.x, at.y, at.z), yaw: at.yaw, pitch: at.pitch });
    };
    let last = 0;
    const frame = (time: number) => {
      if (!walking) return;
      requestAnimationFrame(frame);
      const moved = walker.tick(last ? time - last : 16);
      last = time;
      if (!moved) return;
      house.openDoors(walker.doors());
      // The other views show the doors too, but they aren't worth a frame of their own.
      queueMicrotask(showEye);
    };
    const beginWalk = () => {
      if (walking || !walker.start()) return;
      const vps = r.getViewports();
      const active = vps[activeView] as Viewport;
      const vp = active.kind === "plan" ? (vps.find((v) => v.kind !== "plan") ?? active) : active;
      walking = { vp, before: r.cameraOf(vp) };
      setWalkIn(vp.id);
      selection.clear();
      last = 0;
      queueMicrotask(() => {
        showEye();
        requestAnimationFrame(frame);
      });
    };
    const endWalk = () => {
      if (!walking) return;
      const { vp, before } = walking;
      walking = undefined;
      walker.stop();
      house.openDoors(new Map());
      r.setEye(vp, undefined);
      if (r.getViewports().includes(vp)) r.setCamera(vp, before);
      setWalkIn(undefined);
      r.requestRender();
    };
    walks = { begin: beginWalk, end: endWalk };
    /** Where a click wants to go. */
    const walkTo = (vp: Viewport, x: number, y: number) => {
      const hit = hitAt(vp, x, y);
      const at = walker.at();
      if (!at) return;
      const item = hit?.object.userData.item as SelItem | undefined;
      if (item?.kind === "opening") {
        const o = place().variant.buildings[item.building]?.levels[item.level]?.openings[item.id];
        if (o && !isWindow(o.type)) {
          if (!walker.goThrough(item.building, item.level, item.id))
            ui.notify("Something is in the way at that door.");
          return;
        }
      }
      const floor = at.z - EYE;
      if (hit) {
        const n = hit.face?.normal.clone().transformDirection(hit.object.matrixWorld);
        const flat = n && n.z > 0.5;
        // In front of a wall, not in it.
        const away = flat || !n ? 0 : 14;
        const p = [hit.point.x + (n?.x ?? 0) * away, hit.point.y + (n?.y ?? 0) * away] as const;
        if (!walker.goTo(p, flat && hit.point.z < at.z ? hit.point.z : floor)) nowhere();
        return;
      }
      const d = r.rayDir(vp, x, y);
      const ground = groundOf(place().variant);
      if (d.z > -0.01) return;
      const k = Math.min(2000, (ground - at.z) / d.z);
      if (!walker.goTo([at.x + d.x * k, at.y + d.y * k], ground)) nowhere();
    };
    const nowhere = () => ui.notify("There's no way to walk there.");
    const walkKey = (e: KeyboardEvent) => {
      const key = WALK_KEYS[e.code];
      if (!walking || !key) return;
      if (e.type === "keyup") return walker.press(key, false);
      const on = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (on?.closest?.("input, select, textarea, [role^=menu], [role=tree]")) return;
      if (!e.repeat) walker.press(key, true);
      if (key !== "fast") e.preventDefault(); // these keys mean something else elsewhere
    };
    const letGo = () => walker.releaseKeys();
    window.addEventListener("keydown", walkKey, true);
    window.addEventListener("keyup", walkKey, true);
    window.addEventListener("blur", letGo);

    const offViews = r.onViewsChange((vps) => {
      // The plan marks the wall for as long as it's shown.
      if (ui.wall() && !vps.some((v) => v.kind === "wall" || v.eye)) ui.setWall(undefined);
      setViews(
        vps.map((v) => ({
          id: v.id,
          kind: v.kind,
          rect: { ...v.rect },
          perspective: inPerspective(v),
        })),
      );
    });
    let stale = true;
    const offStale = r.onCameraChange(() => {
      stale = true;
    });
    const offFrame = r.onBeforeRender(() => {
      if (!stale) return;
      stale = false;
      // A viewport whose camera didn't move keeps its projection, so what's drawn over it isn't
      // laid out again while another view orbits.
      const before = projections();
      setProjections(
        r.getViewports().map((vp) => {
          const next = snapshot(r, vp);
          const old = before[vp.id];
          return old && sameProjection(old, next) ? old : next;
        }),
      );
    });
    r.zoomToFit();

    const toPage = (x: number, y: number) => {
      const box = r.canvas.getBoundingClientRect();
      return { x: box.left + x, y: box.top + y };
    };
    const choose = (item: SelItem | undefined) => {
      // On the site, one stays there.
      if (place().site) return;
      // A stair shows on two levels: stay on the one that's shown.
      const { buildingId, levelId } = place();
      const shown =
        // An attic shows the roofs over it, which belong to the level below.
        ((item?.kind === "roof" || item?.kind === "roofEdge" || item?.kind === "dormer") &&
          item.building === buildingId &&
          roofsHere(session).roofs.some((r) => r.level === item.level)) ||
        (item?.kind === "chimney" &&
          item.building === buildingId &&
          roofsHere(session).chimneys.some((c) => c.id === item.id)) ||
        (item?.kind === "stair" &&
          item.building === buildingId &&
          [stairsHere(session)].some(({ stairs = [], wells = [] }) =>
            [...stairs, ...wells].some(
              (s) => s.id === item.id && (s.from === levelId || s.to === levelId),
            ),
          ));
      if (item && "level" in item && !shown) ui.choose(item.building, item.level);
    };
    let ctrl = false;
    /** The pointer as the plan's tools see it; none over other views. */
    const toolPointer = (
      x: number,
      y: number,
      e: PointerEvent,
      vp = r.viewportAt(x, y),
      navigating = false,
    ) => {
      // While panning and zooming, Ctrl is for that and not for the tool.
      if (!navigating) ctrl = e.ctrlKey || e.metaKey;
      if (vp?.kind !== "plan" || comparing(vp)) return undefined;
      const at = r.worldAt(vp, x, y);
      const out: ToolPointer = {
        p: [at.x, at.y],
        perPx: r.frameOf(vp).unitsPerPx,
        shift: e.shiftKey,
        ctrl,
        alt: e.altKey,
        fine:
          prefs.current().pressureFine &&
          e.pointerType === "pen" &&
          e.pressure > 0 &&
          e.pressure < LIGHT_PRESSURE,
        type: e.pointerType,
        hit: () => {
          const item = pick(x, y);
          return item && "id" in item && item.kind !== "feature" ? (item as PlanItem) : undefined;
        },
      };
      return out;
    };
    /** The pointer in an elevation: along its right and up, in the building's coordinates. */
    const facePointer = (vp: Viewport, x: number, y: number, e: PointerEvent): FacePointer => {
      const at = r.worldAt(vp, x, y);
      const b = r.basisOf(vp);
      const wall = vp.kind === "wall" ? ui.wall() : undefined;
      const own = wall ? place().variant.buildings[wall.building] : place().building;
      const zero = own?.place ?? { x: 0, y: 0, floorZ: 0 };
      return {
        p: [(at.x - zero.x) * b.right.x + (at.y - zero.y) * b.right.y, at.z - zero.floorZ],
        perPx: r.frameOf(vp).unitsPerPx,
        shift: e.shiftKey,
        fine:
          prefs.current().pressureFine &&
          e.pointerType === "pen" &&
          e.pressure > 0 &&
          e.pressure < LIGHT_PRESSURE,
        type: e.pointerType,
      };
    };
    /** The view that the figure is being dragged in. */
    let carrying: Viewport | undefined;
    let carried = false;
    /** Where a drag that looks around has got to. */
    let looking: { x: number; y: number } | undefined;
    /** The elevation that a press on a door or window began in. */
    let facing: Viewport | undefined;
    const page = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
    /** The plan that a tool's press began in. */
    let press: Viewport | undefined;
    const detach = attachNavigation<SelItem>(
      {
        canvas: r.canvas,
        viewportAt: (x, y) => r.viewportAt(x, y),
        pan: (vp, dx, dy) => (vp.eye ? walker.look(dx, dy) : r.pan(vp, dx, dy)),
        zoom: (vp, f, a) => (vp.eye ? walker.step(-100 * Math.log(f)) : r.zoom(vp, f, a)),
        orbit: (vp, yaw, pitch) => {
          // Back into px, near enough.
          if (vp.eye) return walker.look(-yaw * 125, pitch * 125);
          r.orbit(vp, yaw, pitch, selectionBox().getCenter(new Vector3()));
        },
        changeDistance: (vp, factor) => {
          if (vp.eye || !inPerspective(vp)) return false;
          r.setDistance(vp, vp.distance * factor);
          return true;
        },
        renderContinuously: (ms) => r.renderContinuously(ms),
        follow: (vp, x, y) => {
          const at = r.worldAt(vp, x, y);
          return () => r.toScreen(vp, at);
        },
        pick,
      },
      {
        onActiveViewport: (vp) => {
          activeView = vp.id;
          setActive(vp.id);
        },
        onPointer: (p) => ui.setCursor(cursorAt(r, p.x, p.y)),
        onHover: (hit, x, y, e) => {
          const vp = x === undefined ? undefined : r.viewportAt(x, y as number);
          const plan = vp?.kind === "plan";
          // While walking, only what a click does something with: a door.
          const quiet = vp?.eye ? hit?.kind !== "opening" : plan && !tools.tool().highlights;
          const painting = ui.tool() === "paint";
          ui.setHover(quiet || painting ? undefined : hit);
          if (painting) showPaint(vp, x ?? 0, y ?? 0, e);
          if (!e || x === undefined || y === undefined) return;
          r.canvas.style.cursor = vp && onFigure(vp, x, y) ? "grab" : "";
          const p = toolPointer(x, y, e);
          if (p) tools.hover(p, page(e));
        },
        onLeftDown: (x, y, e) => {
          const vp = r.viewportAt(x, y);
          if (vp && onFigure(vp, x, y)) {
            carrying = vp;
            return;
          }
          if (vp?.eye) {
            looking = { x, y };
            return;
          }
          const view = vp && faceOf(vp.kind);
          if (paints(vp)) return;
          if (vp && view) {
            facing = tools.facade.down({ ...facePointer(vp, x, y, e), item: pick(x, y) }, view)
              ? vp
              : undefined;
            return;
          }
          const p = toolPointer(x, y, e);
          press = p && vp;
          if (p) tools.down(p);
        },
        onLeftDrag: (x, y, e, navigating) => {
          if (carrying) return dragFigure(carrying, x, y);
          if (looking) {
            if (!navigating) walker.look(x - looking.x, y - looking.y);
            looking = { x, y };
            return;
          }
          if (facing) return tools.facade.drag(facePointer(facing, x, y, e));
          const p = press && toolPointer(x, y, e, press, navigating);
          if (p) tools.drag(p, page(e));
        },
        // Between two clicks, what's being drawn keeps up with the view.
        onNavigate: (x, y, e) => {
          const p = toolPointer(x, y, e, undefined, true);
          if (p) tools.hover(p, page(e));
        },
        onLeftUp: (x, y, e, click) => {
          if (carrying) {
            carrying = undefined;
            carried = click; // it isn't a click on what's behind
            return;
          }
          if (looking) {
            looking = undefined;
            const vp = r.viewportAt(x, y);
            if (click && vp?.eye) paints(vp) ? paintAt(vp, x, y, e) : walkTo(vp, x, y);
            return;
          }
          if (facing) tools.facade.up();
          facing = undefined;
          if (!press) return;
          const p = toolPointer(x, y, e, press);
          press = undefined;
          if (p) tools.up(p, click);
        },
        onLeftCancel: () => {
          carrying = undefined;
          looking = undefined;
          press = undefined;
          facing = undefined;
          tools.facade.cancel();
          tools.cancel();
        },
        onSelect: (hit, x, y, e) => {
          if (carried) {
            carried = false;
            return;
          }
          const vp = r.viewportAt(x, y);
          if (vp?.kind === "plan" || vp?.eye) return; // the tools' business
          const seen = vp;
          if (paints(vp)) return paintAt(vp, x, y, e);
          if (e.shiftKey || e.ctrlKey || e.metaKey) return hit && selection.toggle(hit);
          // A second click on cabinets chooses one of them, as in the plan.
          const wall = seen && faceOf(seen.kind)?.wall;
          const again = hit && wall && selection.has(hit) && selection.items().length === 1;
          selection.set(hit ? [hit] : []);
          choose(hit);
          if (seen && wall)
            ui.setUnit(again ? unitOver(wall, hit, facePointer(seen, x, y, e).p) : undefined);
        },
        onContextMenu: (hit, x, y) => {
          press = undefined; // the menu ends what was pressed
          tools.release();
          if (hit && !selection.has(hit)) {
            selection.set([hit]);
            choose(hit);
          }
          ui.openContextMenu({ ...toPage(x, y), target: hit });
        },
        onPieOpen: (x, y) => {
          ui.closeContextMenu();
          ui.setPie({ ...toPage(x, y), sector: undefined });
        },
        onPieMove: (x, y) => {
          const pie = ui.pie();
          if (!pie) return;
          const at = toPage(x, y);
          const sector = pieSector(at.x - pie.x, at.y - pie.y);
          if (sector !== pie.sector) ui.setPie({ ...pie, sector });
        },
        onPieClose: () => {
          const item = PIE_ITEMS[ui.pie()?.sector ?? -1];
          ui.setPie(undefined);
          if (item) actions.get(item.action).run();
        },
      },
      {
        jitter: jitterFor,
        mayOrbit: () => !tools.busy(),
        // A pen hovering with a side switch down reports no pressure.
        dragScale: (e) =>
          e.pointerType === "pen" && e.pressure > 0 && prefs.current().pressureFine
            ? pressureScale(e.pressure)
            : 1,
      },
    );
    /** Only the room is in a picture of its wall. */
    const whiteAround = (canvas: HTMLCanvasElement, vp: Viewport, wall: FaceWall) => {
      const all = wallCorners(wall).map((p) => r.toScreen(vp, p));
      const k = canvas.width / vp.rect.width;
      const rim = (RIM / r.frameOf(vp).unitsPerPx) * k;
      const xs = all.map((p) => (p.x - vp.rect.x) * k);
      const ys = all.map((p) => (p.y - vp.rect.y) * k);
      const [x0, x1] = [Math.min(...xs) - rim, Math.max(...xs) + rim];
      const [y0, y1] = [Math.min(...ys), Math.max(...ys) + rim];
      const c = canvas.getContext("2d");
      if (!c) return;
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, canvas.width, y0);
      c.fillRect(0, y1, canvas.width, canvas.height);
      c.fillRect(0, 0, x0, canvas.height);
      c.fillRect(x1, 0, canvas.width, canvas.height);
    };
    /** At twice its size on screen, or larger if it's small. */
    const savePicture = async (vp: Viewport) => {
      const { width, height } = vp.rect;
      const pixels = Math.max(2 * width, 2400);
      const { title } = session.store.current().meta;
      const make = async () => {
        const { level, site } = place();
        if (vp.kind !== "plan" || !(level || site)) {
          // Without the highlights.
          house.highlight({ selected: () => false, hovered: () => false }, "#000000");
          const canvas = r.picture(vp, pixels);
          const wall = faceOf(vp.kind)?.wall;
          if (wall) whiteAround(canvas, vp, wall);
          repaint();
          return canvasPicture(canvas);
        }
        const { center, unitsPerPx } = r.frameOf(vp);
        const { fullDims: full, dimTextSize } = session.store.current().settings;
        const prims = level
          ? levelPrimitives(level, {
              text: dimTextSize * unitsPerPx,
              dims: ui.dimensionsVisible(),
              full,
              ...stairsHere(session),
              roofs: roofsHere(session).roofs,
              chimneys: roofsHere(session).chimneys,
              platforms: roofsHere(session).platforms,
              ...headroomHere(session),
            })
          : sitePrims(place().variant);
        const at = {
          x: width / 2 - center.x / unitsPerPx,
          y: height / 2 + center.y / unitsPerPx,
          scale: 1 / unitsPerPx,
        };
        return svgPicture(
          () => (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              role="img"
              aria-label="Floor plan"
              class="plan paper"
              viewBox={`0 0 ${width} ${height}`}
            >
              <g
                transform={`translate(${at.x} ${at.y}) scale(${at.scale})`}
                font-size={String(dimTextSize * unitsPerPx)}
              >
                <PlanShapes prims={prims} />
              </g>
            </svg>
          ),
          [width, height],
          pixels,
        );
      };
      try {
        await savePictures([{ name: `${title} - ${label(vp.kind)}`, make }]);
      } catch (e) {
        ui.notify(`The picture couldn't be saved: ${(e as Error).message}`, "error");
      }
    };
    const offRequests = ui.viewRequests.on((req) => {
      // Choosing a view ends a walk.
      if (
        walking &&
        ["view", "wall", "perspective", "outside", "restoreCamera"].includes(req.kind)
      ) {
        endWalk();
        tools.set("select");
      }
      const vp = r.getViewports()[active()] ?? r.getViewports()[0];
      if (!vp) return;
      if (req.kind === "wall") {
        // Beside the plan, if there's another view.
        const other = r.getViewports().find((v) => v.kind !== "plan");
        const to = vp.kind === "plan" ? (other ?? vp) : vp;
        activeView = to.id;
        setActive(to.id);
        // The signal for which wall lags behind.
        queueMicrotask(() => beginWall(to));
      } else if (req.kind === "outside") {
        const to =
          vp.kind === "plan" ? (r.getViewports().find((v) => v.kind !== "plan") ?? vp) : vp;
        activeView = to.id;
        setActive(to.id);
        r.outside(to, req.from, r.sideBounds(), (p) => groundAt(place().variant, [p.x, p.y]));
      } else if (req.kind === "picture") void savePicture(vp);
      else if (req.kind === "view") r.setView(vp, req.view);
      else if (req.kind === "fit") r.zoomToFit();
      else if (req.kind === "fitSelection") r.fitBox(selectionBox(), planSelection());
      else if (req.kind === "camera") req.done(r.cameraOf(vp));
      else if (req.kind === "restoreCamera") {
        // Going to another building fits its plan; this comes after that.
        setTimeout(() => {
          const { center, q, kind } = req.camera;
          if (kind !== "walk") return r.setCamera(vp, req.camera);
          const dir = new Vector3(0, 0, -1).applyQuaternion(new Quaternion(...q).normalize());
          const [x, y, z] = center;
          const [yaw, pitch] = [Math.atan2(dir.y, dir.x), Math.asin(dir.z)];
          if (walker.stand({ x, y, z, yaw, pitch })) tools.set("walk");
        });
      } else if (req.kind === "perspective") r.setPerspective(vp, req.on);
      else if (req.kind === "distance" && inPerspective(vp)) r.stepDistance(vp, req.step);
    });

    session.drawElevation = async (building, side) => {
      const at = place().variant.buildings[building]?.place;
      const parts = await house.parts(building);
      const turn = ((at?.angle ?? 0) * Math.PI) / 180;
      const b = viewBasis(side, turn);
      const view = {
        right: b.right.toArray(),
        up: b.up.toArray(),
        dir: b.dir.toArray(),
      };
      figure.face(b.dir);
      const person = figure.part();
      const lines = await linesOf({ parts: person ? [...parts, person] : parts, view });
      // From the building's own zero.
      const [x, z] = [(at?.x ?? 0) * b.right.x + (at?.y ?? 0) * b.right.y, at?.floorZ ?? 0];
      return lines.map((v, i) => v - (i % 2 ? z : x));
    };
    session.drawPicture = async (building, from, look) => {
      await house.parts(building); // once all is built
      const was = r.look;
      const [first] = r.getViewports();
      if (!first) return undefined;
      const vp: Viewport = {
        ...first,
        eye: undefined,
        q: first.q.clone(),
        own: { ...first.own },
        rect: { x: 0, y: 0, width: 1500, height: 940 },
      };
      posing = look;
      r.look = look;
      try {
        r.outside(vp, from, r.sideBounds(), (p) => groundAt(place().variant, [p.x, p.y]));
        return r.picture(vp, 2400);
      } finally {
        posing = undefined;
        r.look = was;
        r.requestRender();
      }
    };
    session.drawWall = async (ref) => {
      const wall = wallNow(place().variant, ref);
      if (!wall) return new Float32Array();
      const section = wallCut(wall);
      const parts = await house.parts(ref.building, { level: ref.level, section });
      const dir = wallLook(wall);
      const up = new Vector3(0, 0, 1);
      const right = new Vector3().crossVectors(dir, up);
      const { x, z, line } = wall.view;
      const b = place().variant.buildings[ref.building] as Building;
      const start = toSite(b.place, line.at);
      const [x0, z0] = [start[0] * right.x + start[1] * right.y, b.place.floorZ + wall.floor];
      const lines = await linesOf({
        parts,
        view: {
          right: right.toArray(),
          up: up.toArray(),
          dir: dir.toArray(),
          from: section.a[0] * dir.x + section.a[1] * dir.y,
          frame: { x: [x0 + x[0], x0 + x[1]], y: [z0 + z[0], z0 + z[1]] },
        },
      });
      return lines.map((v, i) => v - (i % 2 ? z0 : x0));
    };
    setLive({ r, house, figure });
    if (new URLSearchParams(location.search).has("e2e"))
      (window as unknown as { __mnhd: unknown }).__mnhd = { renderer: r, session, house };
    return () => {
      session.drawElevation = undefined;
      session.drawWall = undefined;
      session.drawPicture = undefined;
      followWall = undefined;
      endWalk();
      walks = undefined;
      window.removeEventListener("keydown", walkKey, true);
      window.removeEventListener("keyup", walkKey, true);
      window.removeEventListener("blur", letGo);
      offRequests();
      offViewport();
      detach();
      offFrame();
      offStale();
      offViews();
      ui.setCursor(undefined);
      setLive(undefined);
      house.dispose();
      figure.dispose();
      r.dispose();
    };
  });

  /** The point under the pointer on the current level's floor, in the building's coordinates. */
  const cursorAt = (r: Renderer, x: number, y: number): [number, number] | undefined => {
    const vp = r.viewportAt(x, y);
    const { building, levelId, site } = place();
    if (!vp) return undefined;
    const p = r.worldAt(vp, x, y);
    if (site && vp.kind === "plan") return [p.x, p.y];
    if (!building || !levelId) return undefined;
    if (vp.kind === "plan") return [p.x, p.y];
    const d = r.rayDir(vp, x, y);
    if (Math.abs(d.z) < 0.05) return undefined; // an elevation: edge-on to the floor
    const floor = building.place.floorZ + (floorHeights(building).get(levelId) ?? 0);
    p.addScaledVector(d, (floor - p.z) / d.z);
    p.x -= building.place.x;
    p.y -= building.place.y;
    p.applyAxisAngle(new Vector3(0, 0, 1), (-building.place.angle * Math.PI) / 180);
    return [p.x, p.y];
  };

  createEffect(
    () => {
      const at = place();
      const shown = new Set<string>();
      for (const [b, { levels }] of Object.entries(at.variant.buildings))
        for (const l of Object.keys(levels)) if (ui.levelShown(b, l)) shown.add(`${b}/${l}`);
      return {
        live: live(),
        at,
        shown,
        colors: session.store.model().colors,
        roofs: ui.roofsShown(),
        ground: ui.groundShown(),
        views: [ui.dollhouse(), ui.oneBuilding(), ui.section(), ui.wall()], // the renderer asks for these
      };
    },
    ({ live: l, at, shown, roofs, ground, colors }) => {
      l?.house.showRoofs(roofs);
      l?.house.showLand(ground);
      if (l) l.r.gridOn = !ground || !landOf(at.variant).parts.length;
      l?.house.showLevels((b, x) => shown.has(`${b}/${x}`));
      l?.house.sync(at.variant, colors);
      followWall?.();
      l?.r.setTurn(((at.building?.place.angle ?? 0) * Math.PI) / 180);
      l?.r.requestRender();
    },
  );
  createEffect(
    () => ({
      live: live(),
      look: lookOf(place().variant, session.store.model().colors, ui.schemeTrial()),
    }),
    ({ live: l, look }) => {
      l?.house.setLook(look);
      l?.r.requestRender();
    },
  );
  createEffect(
    () => ({
      live: live(),
      look: ui.look(),
      sun: sunAt(ui.sun(), place().variant.site),
    }),
    ({ live: l, look, sun }) => {
      if (!l) return;
      l.r.look = look;
      l.house.daylight.set(sun);
      l.r.requestRender();
    },
  );
  createEffect(
    () => ({ tool: ui.tool(), live: live() }),
    ({ tool, live: l }) => {
      if (tool !== "paint") {
        l?.house.tryOut(undefined);
        l?.r.requestRender();
      }
      // One can paint while walking about.
      if (tool === "paint" && walker.at()) return;
      const on = tool === "walk";
      if (l && on) walks?.begin();
      else walks?.end();
    },
  );
  createEffect(
    () => ({ live: live(), at: ui.figure() }),
    ({ live: l, at }) => {
      if (!l) return;
      l.figure.put(at && { x: at[0], y: at[1], z: at[2] });
      l.r.requestRender();
    },
  );
  // Another building has its own coordinates, so its plan starts in the middle. Flipping between
  // copies of a variant, one sees the same place.
  let fitted: string | undefined;
  createEffect(
    () => ({ l: live(), id: `${place().buildingId}` }),
    ({ l, id }) => {
      if (!l || id === fitted) return;
      if (fitted) l.r.fitPlans();
      fitted = id;
    },
  );
  const marks = () => {
    const hover = ui.hover();
    return {
      selected: new Set(selection.items().map(selKey)),
      hovered: hover && selKey(hover),
      light: ui.lightTheme(),
    };
  };
  const paint = (
    l: { r: Renderer; house: House },
    { selected, hovered }: ReturnType<typeof marks>,
  ) => {
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();
    l.r.setColors({
      background: color("--background"),
      gap: color("--border"),
      grid: color("--border-soft"),
    });
    l.house.highlight(
      { selected: (i) => selected.has(selKey(i)), hovered: (i) => hovered === selKey(i) },
      color("--accent"),
    );
  };
  const repaint = () => {
    const l = live();
    if (l) paint(l, marks());
  };
  createEffect(
    () => ({ live: live(), marks: marks() }),
    ({ live: l, marks: m }) => {
      if (l) paint(l, m);
    },
  );
  createEffect(
    () => ({ layout: prefs.prefs().layout.viewports, l: live() }),
    ({ layout, l }) => {
      if (!l || l.r.getLayout() === layout) return;
      if (ui.tool() === "walk") tools.set("select");
      walks?.end();
      l.r.setLayout(layout);
      activeView = 0;
      setActive(0);
    },
  );
  // The active view, for the View menu's perspective items.
  createEffect(
    () => views()[active()],
    (v) => ui.setActiveView(v && { index: v.id, kind: v.kind, perspective: v.perspective }),
  );

  // The second view becomes the other variant's plan, and 3-D again afterwards.
  createEffect(
    () => ({
      l: live(),
      wanted: ui.compare(),
      now: store.variant(),
      all: store.model().variantOrder,
      side: prefs.prefs().layout.viewports === "side",
    }),
    ({ l, wanted, now, all, side }, before) => {
      if (wanted !== undefined && (!side || !all.includes(wanted))) return ui.setCompare(undefined);
      if (wanted === now) return ui.setCompare(before?.now ?? all.find((id) => id !== now));
      const vp = l?.r.getViewports()[1];
      if (!l || !vp || (wanted === undefined) === (before?.wanted === undefined)) return;
      if (wanted !== undefined) {
        l.r.setView(vp, "plan", false);
        l.r.fitPlans();
      } else if (side && vp.kind === "plan") l.r.setView(vp, "iso");
    },
  );

  const pickView = (id: number, kind: PickableView) => {
    const r = live()?.r;
    const vp = r?.getViewports()[id];
    if (vp) r?.setView(vp, kind);
    activeView = id;
    setActive(id);
  };

  /** The view cube's menu: every view, for its own viewport. */
  const viewMenu = (id: number): ContextItem[] => {
    const r = live()?.r;
    const vp = r?.getViewports()[id];
    if (!r || !vp) return [];
    const persp = inPerspective(vp);
    const saved = Object.entries(place().variant.savedViews ?? {});
    return [
      ...VIEWS.map(([view, label, shortcut]) => ({
        label,
        shortcut,
        run: () => pickView(id, view),
      })),
      { label: "From above", run: () => pickView(id, "top") },
      {
        label: "Wall from inside",
        shortcut: "Shift+W",
        run: () => {
          activeView = id;
          setActive(id);
          queueMicrotask(() => actions.get("view.wall").run());
        },
      },
      "-",
      {
        label: "Perspective",
        shortcut: "P",
        checked: persp,
        run: () => r.setPerspective(vp, !persp),
      },
      ...(persp
        ? [
            { heading: "Viewing distance" },
            ...VIEW_DISTANCES.map((d) => ({
              label: d.label,
              checked: Math.abs(vp.distance - d.value) < 1e-6,
              radio: true,
              run: () => r.setDistance(vp, d.value),
            })),
          ]
        : []),
      ...(saved.length
        ? [
            { heading: "Saved views" },
            ...saved.map(([view, { name }]) => ({
              label: name,
              run: () => {
                setActive(id);
                queueMicrotask(() => restoreView(session, view));
              },
            })),
          ]
        : []),
    ];
  };

  /** The view with the time of day: the chosen one, or the first that has a sun. */
  const sunIn = () => {
    if (ui.look() !== "shaded") return undefined;
    const sunny = views().filter((v) => v.kind !== "plan" && v.kind !== "wall");
    return (sunny.find((v) => v.id === active()) ?? sunny[0])?.id;
  };
  const label = (kind: ViewKind) =>
    kind === "plan"
      ? place().site
        ? "Site plan"
        : (place().level?.name ?? "Plan")
      : VIEW_LABELS[kind];

  return (
    <div
      class={["viewports", { drawing: !tools.tool().highlights }]}
      ref={(el) => (container = el)}
    >
      <canvas ref={(el) => (canvas = el)} class="viewport-canvas" aria-label="Views" />
      <For each={views()} keyed={(v) => v.id}>
        {(v) => (
          <div
            class={[
              "viewport-frame",
              {
                active: v().id === active() && views().length > 1,
                walking: v().id === walkIn(),
              },
            ]}
            style={{
              left: `${v().rect.x}px`,
              top: `${v().rect.y}px`,
              width: `${v().rect.width}px`,
              height: `${v().rect.height}px`,
            }}
            data-view={v().kind}
          >
            <Show when={comparing(v()) && projections()[v().id]}>
              {(proj) => <ComparePlan proj={proj()} />}
            </Show>
            <Show when={v().kind === "plan" && !comparing(v()) && projections()[v().id]}>
              {(proj) => (
                <Show when={place().site} fallback={<PlanView proj={proj()} />}>
                  <SiteView proj={proj()} />
                </Show>
              )}
            </Show>
            <Show when={faceOf(v().kind)}>
              {(view) => (
                <Show when={projections()[v().id]}>
                  {(proj) => <FacadeView proj={proj()} view={view()} />}
                </Show>
              )}
            </Show>
            <Show when={v().id === sunIn()}>
              <SunBar />
            </Show>
            <Show when={v().kind === "wall"}>
              <WallBar />
            </Show>
            <span class="viewport-label">
              {v().id === walkIn() ? "Walk" : comparing(v()) ? "" : label(v().kind)}
            </span>
            <Show when={v().id === walkIn()}>
              <WalkMap />
            </Show>
            <Show when={v().id !== walkIn() && projections()[v().id]}>
              {(proj) => (
                <ViewCube
                  proj={proj()}
                  turn={((place().building?.place.angle ?? 0) * Math.PI) / 180}
                  onPick={(kind) => pickView(v().id, kind)}
                  onMenu={(x, y) => {
                    setActive(v().id);
                    ui.openContextMenu({ x, y, items: viewMenu(v().id) });
                  }}
                />
              )}
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}
