/**
 * Asks the worker for meshes, and shares them (design §9). Only what's still wanted is made: while
 * a wall is dragged, shapes that were already passed by are skipped.
 */

import { BufferAttribute, BufferGeometry } from "three";
import type { SolidMesh, SolidSpec } from "../geometry/solids.ts";
import type { SolidsReply, SolidsRequest } from "../geometry/worker.ts";

export interface Shared {
  faces: BufferGeometry;
  edges: BufferGeometry;
}

interface Entry {
  spec: SolidSpec;
  users: number;
  made?: Shared;
}

/** What makes the meshes: the worker, or a stand-in in tests. */
export interface SolidMaker {
  send(request: SolidsRequest): void;
  onReply(listener: (reply: SolidsReply) => void): void;
  dispose(): void;
}

export function workerMaker(onFail: (message: string) => void): SolidMaker {
  const worker = new Worker(new URL("../geometry/worker.ts", import.meta.url), { type: "module" });
  worker.onerror = (e) => onFail(e.message);
  return {
    send: (request) => worker.postMessage(request),
    onReply(listener) {
      worker.onmessage = ({ data }: MessageEvent<SolidsReply>) => listener(data);
    },
    dispose: () => worker.terminate(),
  };
}

export class SolidSource {
  private readonly entries = new Map<string, Entry>();
  private readonly waiting = new Set<string>();
  private busy = false;

  /** `onArrive` is called once for each batch of new meshes. */
  constructor(
    private readonly maker: SolidMaker,
    private readonly onArrive: () => void,
  ) {
    maker.onReply((reply) => this.receive(reply));
  }

  /** Starts using a mesh. Give it back with `release`. */
  hold(key: string, spec: SolidSpec): void {
    const entry = this.entries.get(key);
    if (entry) {
      entry.users++;
      return;
    }
    this.entries.set(key, { spec, users: 1 });
    this.waiting.add(key);
  }

  release(key: string): void {
    const entry = this.entries.get(key);
    if (!entry || --entry.users > 0) return;
    this.entries.delete(key);
    this.waiting.delete(key);
    entry.made?.faces.dispose();
    entry.made?.edges.dispose();
  }

  get(key: string): Shared | undefined {
    return this.entries.get(key)?.made;
  }

  /** Nothing is on its way. */
  get settled(): boolean {
    return !this.busy && !this.waiting.size;
  }

  /** Sends what's waiting, unless the worker is still at the last batch. */
  flush(): void {
    if (this.busy || !this.waiting.size) return;
    const jobs = [...this.waiting].map((key) => ({
      key,
      spec: (this.entries.get(key) as Entry).spec,
    }));
    this.waiting.clear();
    this.busy = true;
    this.maker.send({ jobs });
  }

  dispose(): void {
    this.maker.dispose();
    for (const { made } of this.entries.values()) {
      made?.faces.dispose();
      made?.edges.dispose();
    }
    this.entries.clear();
    this.waiting.clear();
  }

  private receive({ done }: SolidsReply): void {
    this.busy = false;
    for (const { key, mesh, error } of done) {
      const entry = this.entries.get(key);
      if (error) console.error("A solid couldn't be made:", error);
      if (entry && mesh) entry.made = geometries(mesh);
    }
    this.onArrive();
    this.flush();
  }
}

function geometries(m: SolidMesh): Shared {
  const faces = new BufferGeometry();
  faces.setAttribute("position", new BufferAttribute(m.positions, 3));
  faces.setAttribute("normal", new BufferAttribute(m.normals, 3));
  faces.setAttribute("slot", new BufferAttribute(m.slots, 1));
  const edges = new BufferGeometry();
  edges.setAttribute("position", new BufferAttribute(m.edges, 3));
  return { faces, edges };
}
