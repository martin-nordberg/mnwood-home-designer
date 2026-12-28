// Copied from Emmenwood Designer, src/persistence/recent.ts at 9e81b76, and changed.
/**
 * Recent files: file handles in IndexedDB, newest first, at most 20.
 * The same file opened again moves to the top rather than appearing twice.
 */

import { idbDelete, idbEntries, idbPut } from "./idb.ts";

export interface RecentFile {
  id: string;
  name: string;
  handle: FileSystemFileHandle;
  openedAt: number;
  title?: string;
}

export const MAX_RECENT = 20;

async function sameFile(a: FileSystemFileHandle, b: FileSystemFileHandle): Promise<boolean> {
  try {
    return await a.isSameEntry(b);
  } catch {
    return false;
  }
}

export async function listRecent(): Promise<RecentFile[]> {
  try {
    return (await idbEntries<RecentFile>("recent"))
      .map(([, r]) => r)
      .sort((a, b) => b.openedAt - a.openedAt);
  } catch {
    return [];
  }
}

let adding: Promise<void> = Promise.resolve();

/** One at a time, in the order they were asked for, so that two quick saves can't mix. */
export function addRecent(handle: FileSystemFileHandle, title?: string): Promise<void> {
  const at = Date.now();
  adding = adding.catch(() => undefined).then(() => add(handle, title, at));
  return adding;
}

async function add(
  handle: FileSystemFileHandle,
  title: string | undefined,
  openedAt: number,
): Promise<void> {
  const list = await listRecent();
  let id: string = crypto.randomUUID();
  for (const r of list)
    if (await sameFile(r.handle, handle)) {
      id = r.id;
      break;
    }
  await idbPut("recent", id, {
    id,
    name: handle.name,
    handle,
    openedAt,
    ...(title ? { title } : {}),
  } satisfies RecentFile);
  const after = await listRecent();
  for (const old of after.slice(MAX_RECENT)) await idbDelete("recent", old.id);
}

export const removeRecent = (id: string) => idbDelete("recent", id);

export async function clearRecent(): Promise<void> {
  for (const r of await listRecent()) await idbDelete("recent", r.id);
}
