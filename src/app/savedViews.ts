/** Saving the active view with all that it shows, and going back to it [VIEW-09]. */

import { deleteView, saveView } from "../commands/views.ts";
import { newId } from "../model/ids.ts";
import type { SavedView, ViewId } from "../model/types.ts";
import type { Session } from "./session.ts";

export function captureView(session: Session, name: string): SavedView | undefined {
  const { ui, place } = session;
  let camera: SavedView["camera"] | undefined;
  ui.viewRequests.emit({ kind: "camera", done: (c) => (camera = c) });
  if (!camera) return undefined;
  const { buildingId, levelId } = place();
  const { line, on } = ui.section();
  const figure = ui.figure();
  const wall = ui.wall();
  return {
    name,
    camera,
    ...(buildingId ? { building: buildingId } : {}),
    ...(levelId ? { level: levelId } : {}),
    hidden: [...ui.hiddenLevels()],
    roofs: ui.roofsShown(),
    dollhouse: { ...ui.dollhouse() },
    oneBuilding: ui.oneBuilding(),
    ...(ui.look() !== "clean" ? { look: ui.look() } : {}),
    ...(ui.look() === "shaded" ? { sun: { ...ui.sun() } } : {}),
    ...(line && on ? { section: line } : {}),
    ...(camera.kind === "wall" && wall
      ? { wall: { room: wall.room, at: [...wall.at], look: [...wall.look] } }
      : {}),
    ...(figure ? { figure: [...figure] } : {}),
  };
}

export function saveCurrentView(
  session: Session,
  name: string,
  id: ViewId = newId(),
): string | undefined {
  const view = captureView(session, name);
  if (!view) return "There's no view to save.";
  const r = session.store.dispatch(saveView, { id, view });
  return r.ok ? undefined : r.error;
}

export function restoreView(session: Session, id: ViewId): boolean {
  const { ui, place } = session;
  const { variant } = place();
  const v = variant.savedViews?.[id];
  if (!v) return false;
  if (v.building && variant.buildings[v.building]) ui.choose(v.building, v.level);
  ui.setHiddenLevels(v.hidden);
  ui.setRoofsShown(v.roofs);
  ui.setDollhouse(v.dollhouse);
  ui.setOneBuilding(v.oneBuilding);
  // The line stays where it was if this view has none, to turn on again.
  ui.setSection(v.section ? { line: v.section, on: true } : { on: false });
  ui.setFigure(v.figure);
  ui.setLook(v.look ?? "clean");
  if (v.sun) ui.setSun(v.sun);
  if (v.wall && v.building && v.level)
    ui.setWall({ building: v.building, level: v.level, ...v.wall });
  ui.viewRequests.emit({ kind: "restoreCamera", camera: v.camera });
  return true;
}

export const removeView = (session: Session, id: ViewId) =>
  session.store.dispatch(deleteView, { id });
