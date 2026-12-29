// Copied from Emmenwood Designer, src/input/pointer.ts at 9e81b76, and changed.
/** Pointer normalization: a press that moves less than the jitter threshold is a click. */

export interface PressOptions {
  /** Click-vs-drag threshold in CSS px for a pointer type ("pen", "mouse", "touch"). */
  jitter: (pointerType: string) => number;
}

export interface Press {
  x: number;
  y: number;
  type: string;
  /** Moved past the jitter threshold: a drag, not a click. */
  moved: boolean;
}

export interface PressTracker {
  down(e: PointerEvent): Press;
  move(e: PointerEvent): Press | undefined;
  /** The finished press, or undefined when none was in progress. */
  up(): Press | undefined;
  cancel(): void;
  /** The view moved under the press: it began here now. */
  moveOrigin(x: number, y: number): void;
  current(): Press | undefined;
}

export function createPressTracker(options: PressOptions): PressTracker {
  let press: Press | undefined;
  return {
    down(e) {
      press = { x: e.clientX, y: e.clientY, type: e.pointerType, moved: false };
      return press;
    },
    move(e) {
      if (
        press &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) > options.jitter(press.type)
      )
        press.moved = true;
      return press;
    },
    up() {
      const p = press;
      press = undefined;
      return p;
    },
    cancel() {
      press = undefined;
    },
    moveOrigin(x, y) {
      if (press) Object.assign(press, { x, y });
    },
    current: () => press,
  };
}

/**
 * Windows and the browser turn a pen tip that's held still into a right click. Here a pause means
 * nothing: menus come from the right button or the pen's lower switch only [INPUT-02].
 */
export function ignorePenHold(target: Window): void {
  let tip = false;
  const down = (e: PointerEvent) => {
    tip = e.pointerType === "pen" && e.button === 0;
  };
  const menu = (e: MouseEvent) => {
    if (!tip || (e as PointerEvent).pointerType === "mouse") return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  // The menu key isn't a held pen.
  const key = () => {
    tip = false;
  };
  target.addEventListener("pointerdown", down, true);
  target.addEventListener("keydown", key, true);
  target.addEventListener("contextmenu", menu, true);
}
