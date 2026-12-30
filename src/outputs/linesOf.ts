/** Asks a worker of its own for the lines of an elevation. */

import type { Lines } from "./hiddenLines.ts";
import type { LinesReply, LinesRequest } from "./linesWorker.ts";

export function linesOf(request: LinesRequest): Promise<Lines> {
  const worker = new Worker(new URL("./linesWorker.ts", import.meta.url), { type: "module" });
  return new Promise<Lines>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<LinesReply>) =>
      "lines" in data ? resolve(data.lines) : reject(new Error(data.error));
    worker.onerror = (e) => reject(new Error(e.message));
    worker.postMessage(request);
  }).finally(() => worker.terminate());
}
