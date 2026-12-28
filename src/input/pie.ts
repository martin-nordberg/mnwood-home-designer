// Copied from Emmenwood Designer, src/input/pie.ts at 9e81b76, and changed.
/**
 * Pie menus and pen-pressure fine control: the geometry, apart from the UI.
 */

/** The pie's eight commands, clockwise from the top. */
export const PIE_ITEMS = [
  { action: "tool.select", label: "Select" },
  { action: "tool.wall", label: "Wall" },
  { action: "tool.door", label: "Door" },
  { action: "tool.window", label: "Window" },
  { action: "view.fit", label: "Zoom to fit" },
  { action: "tool.room", label: "Room" },
  { action: "tool.measure", label: "Measure" },
  { action: "edit.undo", label: "Undo" },
] as const;

/** Released within this many CSS px of the center, the pie picks nothing. */
export const PIE_DEAD_ZONE = 18;

/**
 * The sector a flick points to, 0 at the top and clockwise, from the screen offset (y down);
 * undefined inside the dead zone.
 */
export function pieSector(
  dx: number,
  dy: number,
  count = 8,
  dead = PIE_DEAD_ZONE,
): number | undefined {
  if (Math.hypot(dx, dy) < dead) return undefined;
  // Clockwise from up: atan2 of (right, up).
  const a = Math.atan2(dx, -dy);
  const step = (2 * Math.PI) / count;
  return ((Math.round(a / step) % count) + count) % count;
}

/**
 * How much of a drag counts at this pen pressure: 1/4 at a light touch (0.2 or less)
 * up to all of it when pressing firmly (0.8 or more).
 */
export function pressureScale(pressure: number): number {
  const p = Math.min(1, Math.max(0, (pressure - 0.2) / 0.6));
  return 0.25 + 0.75 * p;
}
