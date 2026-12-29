// Copied from Emmenwood Designer, src/input/navigation.ts at 9e81b76, and changed.
/**
 * Viewport pointer and keyboard handling.
 *
 *   middle-drag            pan
 *   Ctrl + middle-drag     zoom about the press point (drag up = zoom out, down = zoom in)
 *   Ctrl+Shift + middle-drag  perspective views: viewing distance (drag up = closer); else zoom
 *   Alt + middle-drag      orbit around the selection, or the whole model
 *   wheel                  zoom toward the cursor
 *   left click             select (a press that moves less than the jitter threshold)
 *   right click            context menu
 *   right drag             pie menu: flick toward a tool and release
 *
 * Panning and zooming also work while the left button or pen tip is down, so a drawing can start
 * and end in close-up. Ctrl can be pressed and released on the way. Orbiting doesn't: a drawing
 * would lose its plan.
 *
 * A second button of the same pointer doesn't send pointerdown or pointerup: it shows only in the
 * `buttons` of a pointermove. A pen driver may also send its switch as a mouse of its own. Both
 * ways work.
 *
 * The Wacom Intuos pen sends the same events: tip = left, side switches = middle / right. With
 * pressure on (INPUT-20), a light pen touch makes the zoom and distance drags finer.
 */

import type { Viewport } from "../render/renderer.ts";
import { createPressTracker } from "./pointer.ts";

/** What navigation needs from a renderer; picking is optional. */
export interface NavHost<H> {
  canvas: HTMLCanvasElement;
  viewportAt(x: number, y: number): Viewport | undefined;
  pan(vp: Viewport, dx: number, dy: number): void;
  zoom(vp: Viewport, factor: number, anchor: { x: number; y: number }): void;
  orbit(vp: Viewport, yaw: number, pitch: number): void;
  /** Multiply a perspective view's viewing distance; undefined or false for other views. */
  changeDistance?(vp: Viewport, factor: number): boolean;
  renderContinuously(ms: number): void;
  /** Keeps hold of the place at a canvas point: says where it is after the view has changed. */
  follow?(vp: Viewport, x: number, y: number): () => { x: number; y: number };
  pick?(x: number, y: number): H | undefined;
  setHovered?(hit: H | undefined): void;
  setSelected?(hit: H | undefined): void;
}

export type Gesture = "pan" | "zoom" | "orbit" | "distance";

export interface PointerInfo {
  type: string;
  pressure: number;
  buttons: number;
  x: number;
  y: number;
  gesture: Gesture | undefined;
}

export interface NavigationCallbacks<H> {
  onPointer?(info: PointerInfo): void;
  /** The pointer moved (once per frame); hit is what's under it. No position when it left. */
  onHover?(hit: H | undefined, x?: number, y?: number, e?: PointerEvent): void;
  /** Left button (pen tip) pressed over a viewport. */
  onLeftDown?(x: number, y: number, e: PointerEvent): void;
  /** Movement while pressed, after the jitter threshold (every event, not per frame). */
  onLeftDrag?(x: number, y: number, e: PointerEvent, navigating: boolean): void;
  /** The view moved under a pointer that isn't pressing. */
  onNavigate?(x: number, y: number, e: PointerEvent): void;
  /** Left button released, for a click at the place that was pressed; click = it never passed the jitter threshold. */
  onLeftUp?(x: number, y: number, e: PointerEvent, click: boolean): void;
  /** The browser took the pointer away mid-press. */
  onLeftCancel?(): void;
  /** A click (a press that moved less than the jitter threshold), with its position. */
  onSelect?(hit: H | undefined, x: number, y: number, e: PointerEvent): void;
  onContextMenu?(hit: H | undefined, x: number, y: number): void;
  /** A right press dragged past the jitter threshold: the pie opens at the press. */
  onPieOpen?(x: number, y: number): void;
  onPieMove?(x: number, y: number): void;
  /** The right button came up: pick what the pie points to. */
  onPieClose?(x: number, y: number): void;
  onActiveViewport?(vp: Viewport): void;
}

export interface NavigationOptions {
  /** Movement (CSS px) below which a press counts as a click. */
  jitterPen: number;
  jitterMouse: number;
  /** Live threshold by pointer type; overrides the two numbers (preferences can change). */
  jitter?: (pointerType: string) => number;
  /**
   * How much of a zoom or distance drag counts for this pointer event: 1 unless pen
   * pressure is turned on. Live, as preferences change.
   */
  dragScale?: (e: PointerEvent) => number;
  /** False while something is being drawn, also between clicks. */
  mayOrbit?: () => boolean;
}

const DEFAULTS: NavigationOptions = { jitterPen: 4, jitterMouse: 2 };
const ORBIT_RADIANS_PER_PX = 0.008;
const ZOOM_PER_PX = 0.006;
const WHEEL_ZOOM = 0.0015;

/** Attach navigation to the host's canvas. Returns a function that detaches everything. */
export function attachNavigation<H>(
  host: NavHost<H>,
  callbacks: NavigationCallbacks<H> = {},
  options: Partial<NavigationOptions> = {},
): () => void {
  const opts = { ...DEFAULTS, ...options };
  const canvas = host.canvas;
  canvas.style.touchAction = "none"; // no browser pan/zoom gestures over the canvas

  let gesture:
    | {
        id: number;
        kind: Gesture;
        vp: Viewport;
        lastX: number;
        lastY: number;
        anchor: { x: number; y: number };
      }
    | undefined;
  const local0 = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  /** The left press: its pointer, its viewport, and where its place has gone. */
  let left: { id: number; vp: Viewport; at?: () => { x: number; y: number } } | undefined;
  const presses = createPressTracker({
    jitter: opts.jitter ?? ((type) => (type === "pen" ? opts.jitterPen : opts.jitterMouse)),
  });
  // A right press: a drag becomes a pie; otherwise the context menu, once it's released (the
  // browser's contextmenu event comes at the press on Linux, at the release on Windows).
  let right:
    | {
        id: number;
        x: number;
        y: number;
        type: string;
        pie: boolean;
        menu?: { x: number; y: number };
      }
    | undefined;
  let skipMenu = false;
  let pointerInside = false;
  let altUsed = false;
  let active: Viewport | undefined;
  let hoverQueued = false;
  let lastMove: PointerEvent | undefined;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const report = (e: PointerEvent) => {
    const p = local(e);
    callbacks.onPointer?.({
      type: e.pointerType,
      pressure: e.pressure,
      buttons: e.buttons,
      x: p.x,
      y: p.y,
      gesture: gesture?.kind,
    });
  };

  const setActive = (vp: Viewport | undefined) => {
    if (vp && vp !== active) {
      active = vp;
      callbacks.onActiveViewport?.(vp);
    }
  };

  const anchorIn = (vp: Viewport, p: { x: number; y: number }) => ({
    x: p.x - vp.rect.x - vp.rect.width / 2,
    y: p.y - vp.rect.y - vp.rect.height / 2,
  });

  /** What a middle-drag does with these keys. Orbiting is chosen at its start only. */
  const dragKind = (e: PointerEvent): Gesture =>
    e.ctrlKey ? (e.shiftKey ? "distance" : "zoom") : "pan";

  const startGesture = (e: PointerEvent, vp: Viewport) => {
    const orbit = e.altKey && !left && opts.mayOrbit?.() !== false;
    if (e.altKey) altUsed = true;
    gesture = {
      id: e.pointerId,
      kind: orbit ? "orbit" : dragKind(e),
      vp,
      lastX: e.clientX,
      lastY: e.clientY,
      anchor: anchorIn(vp, local(e)),
    };
    host.renderContinuously(250);
  };

  /** The view moved: what's being drawn goes on from where the pointer is now. */
  const navigated = (e: PointerEvent, p: { x: number; y: number }) => {
    const press = presses.current();
    if (!press) return callbacks.onNavigate?.(p.x, p.y, e);
    if (left?.at) {
      const at = left.at();
      const r = canvas.getBoundingClientRect();
      presses.moveOrigin(at.x + r.left, at.y + r.top);
    }
    const now = presses.move(e);
    if (now?.moved) callbacks.onLeftDrag?.(p.x, p.y, e, true);
  };

  const finishLeft = (e: PointerEvent) => {
    left = undefined;
    const press = presses.up();
    if (!press) return;
    const click = !press.moved;
    // A click counts where it was pressed: a trembling pen may lift beside a thin wall.
    const p = click ? local0(press.x, press.y) : local(e);
    callbacks.onLeftUp?.(p.x, p.y, e, click);
    if (click && (host.setSelected || callbacks.onSelect)) {
      const hit = host.pick?.(p.x, p.y);
      host.setSelected?.(hit);
      callbacks.onSelect?.(hit, p.x, p.y, e);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    const p = local(e);
    const vp = left?.vp ?? host.viewportAt(p.x, p.y);
    if (!vp) return;
    setActive(vp);
    if (e.button === 1) {
      e.preventDefault(); // no autoscroll (Windows) or paste (Linux)
      startGesture(e, vp);
      canvas.setPointerCapture(e.pointerId);
    } else if (e.button === 0) {
      presses.down(e);
      left = { id: e.pointerId, vp, at: host.follow?.(vp, p.x, p.y) };
      canvas.setPointerCapture(e.pointerId);
      callbacks.onLeftDown?.(p.x, p.y, e);
    } else if (e.button === 2 && callbacks.onPieOpen) {
      right = { id: e.pointerId, x: p.x, y: p.y, type: e.pointerType, pie: false };
      skipMenu = false;
      canvas.setPointerCapture(e.pointerId);
    }
    report(e);
  };

  const onPointerMove = (e: PointerEvent) => {
    lastMove = e;
    // Buttons that went down or up while another one is held.
    if (left?.id === e.pointerId && !(e.buttons & 1)) finishLeft(e);
    if (gesture?.id === e.pointerId && !(e.buttons & 4)) gesture = undefined;
    else if (!gesture && left?.id === e.pointerId && e.buttons & 4) startGesture(e, left.vp);
    if (gesture) {
      if (gesture.kind !== "orbit" && gesture.kind !== dragKind(e)) {
        gesture.kind = dragKind(e);
        gesture.anchor = anchorIn(gesture.vp, local0(gesture.lastX, gesture.lastY));
      }
      const dx = e.clientX - gesture.lastX;
      const dy = e.clientY - gesture.lastY;
      gesture.lastX = e.clientX;
      gesture.lastY = e.clientY;
      const fine = opts.dragScale?.(e) ?? 1;
      if (gesture.kind === "pan") host.pan(gesture.vp, dx, dy);
      else if (gesture.kind === "distance") {
        // Up moves the eye closer (stronger perspective); an orthographic view zooms instead.
        if (!host.changeDistance?.(gesture.vp, Math.exp(dy * fine * ZOOM_PER_PX)))
          host.zoom(gesture.vp, Math.exp(-dy * fine * ZOOM_PER_PX), gesture.anchor);
      } else if (gesture.kind === "zoom")
        host.zoom(gesture.vp, Math.exp(-dy * fine * ZOOM_PER_PX), gesture.anchor);
      else host.orbit(gesture.vp, -dx * ORBIT_RADIANS_PER_PX, dy * ORBIT_RADIANS_PER_PX);
      host.renderContinuously(250);
      if (dx || dy) navigated(e, local(e));
      report(e);
      return;
    }
    report(e);
    if (right && e.pointerId === right.id) {
      const p = local(e);
      const jitter = (opts.jitter ?? ((t) => (t === "pen" ? opts.jitterPen : opts.jitterMouse)))(
        right.type,
      );
      if (!right.pie && Math.hypot(p.x - right.x, p.y - right.y) > Math.max(jitter, 6)) {
        right.pie = true;
        callbacks.onPieOpen?.(right.x, right.y);
      }
      if (right.pie) callbacks.onPieMove?.(p.x, p.y);
      return;
    }
    const press = presses.move(e);
    if (press?.moved) {
      const p = local(e);
      callbacks.onLeftDrag?.(p.x, p.y, e, false);
    }
    // Hover pick, at most once per frame; works for a hovering pen (no buttons).
    if (!hoverQueued) {
      hoverQueued = true;
      requestAnimationFrame(() => {
        hoverQueued = false;
        if (!lastMove || gesture) return;
        const p = local(lastMove);
        setActive(host.viewportAt(p.x, p.y));
        const hit = host.pick?.(p.x, p.y);
        host.setHovered?.(hit);
        callbacks.onHover?.(hit, p.x, p.y, lastMove);
      });
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (right && e.button === 2 && e.pointerId === right.id) {
      const r = right;
      right = undefined;
      const p = local(e);
      if (r.pie) {
        callbacks.onPieClose?.(p.x, p.y);
        skipMenu = true; // Windows sends contextmenu after this
      } else if (r.menu) {
        skipMenu = true;
        callbacks.onContextMenu?.(host.pick?.(r.menu.x, r.menu.y), r.menu.x, r.menu.y);
      }
    }
    // All of this pointer's buttons are up now, whichever was the last.
    if (gesture?.id === e.pointerId) gesture = undefined;
    if (left?.id === e.pointerId) finishLeft(e);
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    report(e);
  };

  const onPointerCancel = (e: PointerEvent) => {
    // Another pointer's end, such as a pen switch's own mouse, isn't the drawing's.
    if (left && left.id !== e.pointerId) {
      if (gesture?.id === e.pointerId) gesture = undefined;
      return;
    }
    left = undefined;
    if (right?.pie) callbacks.onPieClose?.(Number.NaN, Number.NaN);
    right = undefined;
    gesture = undefined;
    if (presses.current()) callbacks.onLeftCancel?.();
    presses.cancel();
  };

  const onWheel = (e: WheelEvent) => {
    const p = local(e);
    const vp = left?.vp ?? host.viewportAt(p.x, p.y);
    if (!vp) return;
    e.preventDefault();
    setActive(vp);
    host.zoom(vp, Math.exp(e.deltaY * WHEEL_ZOOM), anchorIn(vp, p)); // scroll down = zoom out
    if (lastMove) navigated(lastMove, p);
  };

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault(); // our own menu instead of the browser's
    const p = local(e);
    // Mid-press (Linux): wait for the release, which may turn out to be a pie.
    if (right) {
      if (!right.pie) right.menu = p;
      return;
    }
    if (skipMenu) {
      skipMenu = false;
      return;
    }
    callbacks.onContextMenu?.(host.pick?.(p.x, p.y), p.x, p.y);
  };

  // Middle-button defaults are tied to mousedown/auxclick, not only pointer events.
  const onMouseDown = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault();
  };
  const onAuxClick = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault();
  };

  // On Windows, releasing Alt focuses the browser's menu; stop that for Alt used in navigation.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Alt" && (pointerInside || gesture)) {
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "Alt" && (altUsed || pointerInside)) {
      e.preventDefault();
      altUsed = false;
    }
  };

  const onEnter = () => {
    pointerInside = true;
  };
  const onLeave = () => {
    pointerInside = false;
    if (!gesture) {
      host.setHovered?.(undefined);
      callbacks.onHover?.(undefined);
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  canvas.addEventListener("pointerenter", onEnter);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);
  canvas.addEventListener("mousedown", onMouseDown);
  canvas.addEventListener("auxclick", onAuxClick);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return () => {
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerCancel);
    canvas.removeEventListener("pointerenter", onEnter);
    canvas.removeEventListener("pointerleave", onLeave);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("contextmenu", onContextMenu);
    canvas.removeEventListener("mousedown", onMouseDown);
    canvas.removeEventListener("auxclick", onAuxClick);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  };
}
