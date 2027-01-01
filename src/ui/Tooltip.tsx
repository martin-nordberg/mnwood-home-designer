// Copied from Emmenwood Designer, src/ui/Tooltip.tsx at 3a72f45, and changed.
/**
 * The app's tooltips [UI-07], in place of the browser's. Any element (HTML or SVG) with
 * a `data-tip` attribute has one; this one component, mounted once, shows it when the pointer
 * (mouse or hovering pen) has been over the element for a moment. A press, a key, the wheel or
 * leaving hides it, and it then waits for the pointer to come back.
 *
 * Don't use the `title` attribute, or `<title>` in an on-screen SVG: the browser would show its
 * own tooltip.
 */

import { createEffect, createSignal, onSettled } from "solid-js";
import { placeTip } from "./tooltipPlace.ts";

/** How long the pointer is over an element before its tooltip shows. */
export const TIP_DELAY_MS = 600;

interface Shown {
  text: string;
  target: Element;
  x: number;
  y: number;
}

export function Tooltip() {
  const [shown, setShown] = createSignal<Shown | undefined>(undefined, { ownedWrite: true });
  let el: HTMLDivElement | undefined;

  onSettled(() => {
    /** The element under the pointer that has a tooltip, shown or not. */
    let over: Element | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pointer = { x: 0, y: 0 };
    const hide = () => {
      clearTimeout(timer);
      setShown(undefined);
    };
    const leave = () => {
      over = undefined;
      hide();
    };
    const onOver = (e: PointerEvent) => {
      const at = e.target instanceof Element ? e.target.closest("[data-tip]") : null;
      const target = at ?? undefined;
      if (target === over) return;
      leave();
      over = target;
      // Not for a finger, which can't hover, nor in the middle of a drag.
      if (!target || e.pointerType === "touch" || e.buttons) return;
      pointer = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        const text = target.getAttribute("data-tip");
        if (text && target.isConnected) setShown({ text, target, ...pointer });
      }, TIP_DELAY_MS);
    };
    const onMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
    };
    const onOut = (e: PointerEvent) => {
      if (!e.relatedTarget) leave(); // out of the window, or the pen lifted away
    };
    const capture = { capture: true, passive: true };
    document.addEventListener("pointerover", onOver, capture);
    document.addEventListener("pointermove", onMove, capture);
    document.addEventListener("pointerout", onOut, capture);
    const hiders = ["pointerdown", "keydown", "wheel", "scroll", "dragstart"] as const;
    for (const type of hiders) document.addEventListener(type, hide, capture);
    window.addEventListener("blur", leave);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", onOver, capture);
      document.removeEventListener("pointermove", onMove, capture);
      document.removeEventListener("pointerout", onOut, capture);
      for (const type of hiders) document.removeEventListener(type, hide, capture);
      window.removeEventListener("blur", leave);
    };
  });

  createEffect(shown, (s) => {
    if (!s || !el) return;
    const tip = el;
    // A popover is in the browser's top layer, so it shows over modal dialogs too.
    tip.showPopover();
    const at = placeTip(
      s.target.getBoundingClientRect(),
      s,
      { width: tip.offsetWidth, height: tip.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
    return () => tip.hidePopover();
  });

  return (
    <div ref={(d) => (el = d)} class="tooltip" role="tooltip" popover="manual">
      {shown()?.text}
    </div>
  );
}
