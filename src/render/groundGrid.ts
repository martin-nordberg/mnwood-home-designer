/** The ground in 3-D views: 10 ft squares over 400 ft, left out where a basement is. */

type Point = readonly [number, number];

const HALF = 2400;
const STEP = 120;

/** Ends of lines, three numbers each. The outlines are where there's no ground. */
export function groundLines(holes: readonly (readonly Point[])[]): Float32Array<ArrayBuffer> {
  const out: number[] = [];
  for (const k of [0, 1] as const)
    for (let at = -HALF; at <= HALF; at += STEP) {
      // Where the line, along the other axis, crosses the outlines: in at one, out at the next.
      const cuts = holes.map((ring) =>
        ring
          .flatMap((a, i) => {
            const b = ring[(i + 1) % ring.length] as Point;
            // Each corner belongs to one of its two sides.
            if (a[k] > at === b[k] > at) return [];
            const j = 1 - k;
            const [p, q] = [a[j] as number, b[j] as number];
            return [p + ((q - p) * (at - a[k])) / (b[k] - a[k])];
          })
          .sort((x, y) => x - y),
      );
      let spans: Point[] = [[-HALF, HALF]];
      for (const c of cuts)
        for (let i = 0; i + 1 < c.length; i += 2) {
          const [from, to] = [c[i] as number, c[i + 1] as number];
          spans = spans.flatMap(([s, e]): Point[] => [
            [s, Math.min(e, from)],
            [Math.max(s, to), e],
          ]);
          spans = spans.filter(([s, e]) => e - s > 0.01);
        }
      for (const [s, e] of spans) out.push(...(k ? [s, at, 0, e, at, 0] : [at, s, 0, at, e, 0]));
    }
  return new Float32Array(out);
}
