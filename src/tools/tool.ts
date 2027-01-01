// Copied from Emmenwood Designer, src/tools/tool.ts at 9e81b76, and changed for the plan.
/**
 * The tool interface (design §15) [UI-05]. Every plan tool is a small state machine: pointer
 * events in the building's inches, keys, a status-bar prompt, and optional exact entry. What it
 * shows is a list of shapes, so a tool needs no DOM and can be tested by itself.
 */

import type { Session } from "../app/session.ts";
import type { ToolId } from "../app/ui.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { PlanItem } from "../plan/pick.ts";

export interface ToolPointer {
  /** Where it is in the plan. */
  p: P2;
  /** Inches of the plan in a CSS pixel. */
  perPx: number;
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  /** A pen that barely touches, with fine control turned on [INPUT-03]. */
  fine: boolean;
  type: string;
  /** What's under it. */
  hit(): PlanItem | undefined;
}

/** One box of an exact entry. An empty one keeps what the pointer shows. */
export interface EntryField {
  label: string;
  /** What a plain number means [UNIT-06]. */
  unit: "feet" | "inches" | "degrees";
}

/** Something a tool shows over the plan, in its inches. */
export type Shape =
  | { kind: "path"; d: string; style: "ghost" | "guide" | "outline" | "measure" }
  /** A text beside a line, kept readable. */
  | { kind: "label"; at: P2; text: string; angle?: number }
  | { kind: "mark"; at: P2; snap: string }
  /** Something to drag or click: `offset` is on screen, in px along the plan's axes. */
  | { kind: "handle"; at: P2; offset: P2; icon: HandleIcon };

export type HandleIcon = "size" | "hinge" | "swing" | "turn";

export interface Tool {
  readonly id: ToolId;
  /** Status-bar text; may read signals. */
  prompt(): string;
  /** Highlights what's under the pointer. */
  readonly highlights?: boolean;
  /** Movement with no button pressed. */
  onHover?(p: ToolPointer): void;
  /** Left button (pen tip) pressed. */
  onDown?(p: ToolPointer): void;
  /** Movement while pressed, once past the jitter threshold. */
  onDrag?(p: ToolPointer): void;
  /** Left button released; click = it never moved past the threshold. */
  onUp?(p: ToolPointer, click: boolean): void;
  /** Returns true when the key was used. Escape comes here first. */
  onKey?(e: Pick<KeyboardEvent, "key">): boolean;
  /** Something is being drawn that goes on after the button is released, until another click. */
  busy?(): boolean;
  /** Abandon what's in progress (a tool switch, a lost pointer). */
  onCancel?(): void;
  /** While this returns fields, typing a number opens the exact-entry box. */
  entry?(): EntryField[] | undefined;
  onEntry?(values: (number | undefined)[]): void;
  shapes?(): Shape[];
}

export type ToolFactory = (session: Session) => Tool;
