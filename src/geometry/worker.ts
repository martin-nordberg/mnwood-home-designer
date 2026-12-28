/** Runs the geometry kernel off the main thread (design §9). It keeps nothing between requests. */

import wasmUrl from "manifold-3d/manifold.wasm?url";
import { createManifoldKernel } from "./kernel/manifold.ts";
import { buildSolid, type SolidMesh, type SolidSpec } from "./solids.ts";

export interface SolidsRequest {
  jobs: { key: string; spec: SolidSpec }[];
}
export interface SolidsReply {
  done: { key: string; mesh?: SolidMesh; error?: string }[];
}

const kernel = createManifoldKernel({ wasmUrl });

self.onmessage = async ({ data }: MessageEvent<SolidsRequest>) => {
  let done: SolidsReply["done"];
  try {
    const k = await kernel;
    done = data.jobs.map(({ key, spec }) => {
      try {
        return { key, mesh: buildSolid(k, spec) };
      } catch (e) {
        return { key, error: String(e) };
      }
    });
  } catch (e) {
    done = data.jobs.map(({ key }) => ({ key, error: String(e) }));
  }
  const buffers = done.flatMap(({ mesh }) =>
    mesh ? Object.values(mesh).map((a) => a.buffer) : [],
  );
  (self as unknown as { postMessage(m: SolidsReply, t: Transferable[]): void }).postMessage(
    { done },
    buffers,
  );
};
