/** Where a tracing image lies in the plan [FILE-07]. */

import type { P2 } from "../derive/wallGraph.ts";
import type { Asset, TracingImage } from "../model/types.ts";

/** Its corners in the plan, counter-clockwise from the lower left. */
export function tracingCorners(t: TracingImage, asset: Asset): P2[] {
  const [w, h] = [(asset.width * t.scale) / 2, (asset.height * t.scale) / 2];
  const a = (t.angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (
    [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h],
    ] as const
  ).map(([x, y]): P2 => [t.x + x * c - y * s, t.y + x * s + y * c]);
}

export function onTracing(p: P2, t: TracingImage, asset: Asset): boolean {
  const a = (-t.angle * Math.PI) / 180;
  const [dx, dy] = [p[0] - t.x, p[1] - t.y];
  const x = dx * Math.cos(a) - dy * Math.sin(a);
  const y = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(x) <= (asset.width * t.scale) / 2 && Math.abs(y) <= (asset.height * t.scale) / 2;
}

/** The same picture with two of its points a known distance apart. The first one stays put. */
export function scaledTo(t: TracingImage, a: P2, b: P2, distance: number): Partial<TracingImage> {
  const k = distance / Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { scale: t.scale * k, x: a[0] + (t.x - a[0]) * k, y: a[1] + (t.y - a[1]) * k };
}
