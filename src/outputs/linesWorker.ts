/** Works out the lines of elevations off the main thread. */

import { hiddenLines, type LinePart, type Lines, type LineView } from "./hiddenLines.ts";

export interface LinesRequest {
  parts: LinePart[];
  view: LineView;
}
export type LinesReply = { lines: Lines } | { error: string };

self.onmessage = ({ data }: MessageEvent<LinesRequest>) => {
  let reply: LinesReply;
  try {
    reply = { lines: hiddenLines(data.parts, data.view) };
  } catch (e) {
    reply = { error: String(e) };
  }
  (self as unknown as { postMessage(m: LinesReply): void }).postMessage(reply);
};
