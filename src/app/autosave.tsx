// Copied from Emmenwood Designer, src/app/autosave.tsx at 9e81b76, and changed.
/**
 * Autosave and recovery. While the design has unsaved changes it
 * is written to OPFS every 30 s, when the window is hidden, and straight after a large change
 * (many at once). Saving the file, or undoing back to it, deletes the autosave.
 *
 * On startup, autosaves whose window is gone are offered for recovery: the first into this window
 * if it's empty, the rest into new windows (`?recover=<id>`). A recovering window takes the old
 * session's lock, loads it as unsaved work, saves it under its own session and deletes the old
 * one, so two windows never recover the same autosave.
 */

import { createEffect, createRoot, For } from "solid-js";
import { wrapFile } from "../model/factory.ts";
import type { Design } from "../model/types.ts";
import {
  type AutosaveRecord,
  autosaveRecord,
  autosaveSupported,
  deleteAutosave,
  holdSessionLock,
  orphanedAutosaves,
  readAutosave,
  writeAutosave,
} from "../persistence/autosave.ts";
import type { Session } from "./session.ts";

export const AUTOSAVE_INTERVAL_MS = 30_000;
/** A change touching this many patches is "large": autosave at once. */
const LARGE_CHANGE = 40;

export interface Autosaver {
  id: string;
  /** Write now (or delete the autosave if there's nothing unsaved). */
  now(): Promise<void>;
  stop(): void;
}

export function startAutosave(session: Session, id = crypto.randomUUID()): Autosaver | undefined {
  if (!autosaveSupported()) return undefined;
  const { store, files } = session;
  void holdSessionLock(id);
  let written = false;
  let lastWrite: unknown;
  let chain = Promise.resolve();

  const run = (job: () => Promise<void>) => {
    chain = chain.then(job).catch((e) => console.warn("Autosave failed", e));
    return chain;
  };

  const now = () =>
    run(async () => {
      const model = store.current();
      if (!store.dirty()) {
        if (written) await deleteAutosave(id);
        written = false;
        lastWrite = undefined;
        return;
      }
      if (lastWrite === model) return;
      const opened = files.opened();
      const record: AutosaveRecord = {
        id,
        title: files.fileName() ?? model.meta.title,
        savedAt: Date.now(),
        summary: summary(model),
        ...(opened ? { file: { handle: opened.handle, lastModified: opened.lastModified } } : {}),
      };
      await writeAutosave(record, wrapFile(model));
      written = true;
      lastWrite = model;
    });

  const timer = setInterval(() => {
    if (store.dirty() && lastWrite !== store.current()) void now();
  }, AUTOSAVE_INTERVAL_MS);
  const onHidden = () => {
    if (document.visibilityState === "hidden") void now();
  };
  document.addEventListener("visibilitychange", onHidden);
  const offPatches = store.onPatches((patches) => {
    if (patches.length >= LARGE_CHANGE && !store.inPreview()) void now();
  });
  // Saved (or undone back to the saved state): the autosave goes.
  const dispose = createRoot((d) => {
    createEffect(store.dirty, (dirty) => {
      if (!dirty && written) void now();
    });
    return d;
  });

  return {
    id,
    now,
    stop() {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHidden);
      offPatches();
      dispose();
    },
  };
}

/** "2 buildings, 17 walls" in the largest variant. */
export function summary(design: Design): string {
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  let [buildings, walls] = [0, 0];
  for (const v of Object.values(design.variants)) {
    const all = Object.values(v.buildings);
    buildings = Math.max(buildings, all.length);
    walls = Math.max(
      walls,
      all
        .flatMap((b) => Object.values(b.levels))
        .reduce((n, l) => n + Object.keys(l.walls).length, 0),
    );
  }
  return `${count(buildings, "building")}, ${count(walls, "wall")}`;
}

/** Take over an orphaned autosave into this window; false if another window has it. */
export async function recoverInto(
  session: Session,
  saver: Autosaver,
  oldId: string,
): Promise<boolean> {
  return navigator.locks.request(`session:${oldId}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    const record = await autosaveRecord(oldId);
    const result = await readAutosave(oldId);
    if (!result.ok) {
      session.ui.notify(`The autosave couldn't be recovered: ${result.message}`, "error");
      return false;
    }
    session.files.adopt(result.file.design, record?.file);
    await saver.now();
    await deleteAutosave(oldId);
    return true;
  });
}

const when = (t: number) =>
  new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Offer the orphaned autosaves, if any. */
export async function offerRecovery(session: Session, saver: Autosaver): Promise<void> {
  const params = new URLSearchParams(location.search);
  const asked = params.get("recover");
  if (asked) {
    const url = new URL(location.href);
    url.searchParams.delete("recover");
    history.replaceState(history.state, "", url);
    await recoverInto(session, saver, asked);
    return;
  }
  const orphans = (await orphanedAutosaves()).filter((r) => r.id !== saver.id);
  if (!orphans.length) return;
  const n = orphans.length;
  const answer = await session.dialogs.ask({
    title: "Recover unsaved work?",
    message:
      n === 1
        ? "A window closed without saving its changes."
        : `${n} windows closed without saving their changes.`,
    body: () => (
      <ul class="recover-list">
        <For each={orphans}>
          {(r) => (
            <li>
              <strong>{r.title}</strong> · {r.summary} · {when(r.savedAt)}
            </li>
          )}
        </For>
      </ul>
    ),
    buttons: [
      { label: n === 1 ? "Recover" : "Recover all", value: "recover", primary: true },
      { label: "Discard", value: "discard", danger: true },
      { label: "Not now", value: "later" },
    ],
    dismissValue: "later",
  });
  if (answer === "later") return;
  if (answer === "discard") {
    for (const r of orphans)
      await navigator.locks.request(`session:${r.id}`, { ifAvailable: true }, async (lock) => {
        if (lock) await deleteAutosave(r.id);
      });
    return;
  }
  const [first, ...rest] = orphans;
  if (first && session.files.isPristine()) await recoverInto(session, saver, first.id);
  else if (first) rest.unshift(first);
  for (const r of rest) {
    const url = new URL("/", location.origin);
    for (const [k, v] of params) if (k === "e2e") url.searchParams.set(k, v);
    url.searchParams.set("recover", r.id);
    window.open(url, "_blank");
  }
}
