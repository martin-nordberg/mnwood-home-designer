/** The tools that exist so far. Others show disabled. */

import type { ToolId } from "../app/ui.ts";
import { cabinetTool } from "./cabinet.ts";
import { fixtureTool } from "./fixture.ts";
import { furnitureTool } from "./furniture.ts";
import { gardenTool } from "./garden.ts";
import { dimensionTool, measureTool, noteTool } from "./measure.ts";
import { casedTool, doorTool, windowTool } from "./opening.ts";
import { paintTool } from "./paint.ts";
import { placeTool } from "./place.ts";
import { platformTool } from "./platform.ts";
import { roofTool } from "./roof.ts";
import { roomTool } from "./room.ts";
import { routeTool } from "./route.ts";
import { scaleImageTool } from "./scaleImage.ts";
import { sectionTool } from "./section.ts";
import { selectTool } from "./select.ts";
import { sightTool } from "./sight.ts";
import { stairTool } from "./stairs.ts";
import type { ToolFactory } from "./tool.ts";
import { walkTool } from "./walk.ts";
import { wallTool } from "./wall.ts";

export const TOOLS: Partial<Record<ToolId, ToolFactory>> = {
  select: selectTool,
  wall: wallTool,
  room: roomTool,
  door: doorTool,
  window: windowTool,
  opening: casedTool,
  dimension: dimensionTool,
  note: noteTool,
  measure: measureTool,
  stairs: stairTool,
  roof: roofTool,
  paint: paintTool,
  place: placeTool,
  furniture: furnitureTool,
  cabinet: cabinetTool,
  fixture: fixtureTool,
  scaleImage: scaleImageTool,
  section: sectionTool,
  walk: walkTool,
  route: routeTool,
  sight: sightTool,
  garden: gardenTool,
  platform: platformTool,
};
