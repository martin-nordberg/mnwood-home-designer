/**
 * Fuzzes the roof solver: bun scripts/fuzz-roofs.ts <kind> <seconds> [seed]. Prints how many
 * roofs were solved, were impossible (nothing slopes) or failed, and the smallest failures.
 */
import { solveRoof } from "../src/geometry/roofs/solve.ts";
import {
  type EdgeMix,
  type OutlineKind,
  openSides,
  randomEdges,
  randomOutline,
  rng,
} from "../tests/roofs/random.ts";

const kind = (Bun.argv[2] ?? "star") as OutlineKind;
const until = Date.now() + Number(Bun.argv[3] ?? 20) * 1000;
const rand = rng(Number(Bun.argv[4] ?? 1));
const mixes: EdgeMix[] = ["same", "pitches", "gables", "all"];
let solved = 0;
let open = 0;
let slowest = 0;
const bad: { n: number; why: string; text: string }[] = [];
while (Date.now() < until) {
  const outline = randomOutline(rand, kind);
  const mix = mixes[Math.floor(rand() * 4)] as EdgeMix;
  const edges = randomEdges(rand, outline.length, mix);
  const t = performance.now();
  const r = solveRoof({ outline, edges, base: 0 });
  slowest = Math.max(slowest, performance.now() - t);
  const why = r.ok
    ? openSides(r, 0)
      ? "open sides"
      : ""
    : r.reason === "open"
      ? "impossible"
      : r.message;
  if (why === "") solved++;
  else if (why === "impossible") open++;
  else bad.push({ n: outline.length, why, text: JSON.stringify({ mix, outline, edges }) });
}
const why = new Map<string, number>();
for (const b of bad) why.set(b.why, (why.get(b.why) ?? 0) + 1);
console.log(kind, { solved, open, bad: bad.length, slowest: Math.round(slowest) }, [...why]);
for (const b of bad.sort((a, b) => a.n - b.n).slice(0, 2)) console.log(b.why, b.text);
