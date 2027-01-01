// Copied from Emmenwood Designer, src/ui/measure/MeasureInput.tsx at 9e81b76, and changed.
/**
 * The measurement control [UNIT-03]: text box and up/down arrows side by side, slider below.
 * Dragging the slider or holding an arrow previews the value; releasing commits it as one undo
 * step. Typed values are committed on Enter or blur.
 */

import { createSignal, For, onSettled, Show } from "solid-js";
import { formatLength } from "../../model/format.ts";
import { parseLength } from "../../model/parse.ts";
import { FIELD_KINDS, type FieldKind, type FieldKindName } from "../../model/units.ts";
import { clampValue, repeatDelay, sliderRange, snapToStep, stepValue } from "./logic.ts";

export interface MeasureInputProps {
  label: string;
  /** Inches. NaN shows an empty box: the selected items' values differ. */
  value: number;
  /** Sets the unit, ranges and steps [UNIT-05, UNIT-06]. */
  kind: FieldKindName;
  /** A position or offset, which can be zero or negative. */
  signed?: boolean;
  /** Smallest value that may be entered. Without it, a length must be greater than zero. */
  min?: number;
  /** Limits for the slider and the arrows. */
  limit?: { min?: number; max?: number };
  /** Usual sizes, offered as quick picks. */
  quickPicks?: { label?: string; value: number }[];
  disabled?: boolean;
  slider?: boolean;
  onPreview?: (value: number) => void;
  onCommit: (value: number) => void;
  /** Preview ended without a commit. */
  onCancel?: () => void;
}

export function MeasureInput(props: MeasureInputProps) {
  const kind = (): FieldKind => FIELD_KINDS[props.kind];
  const format = (v: number) => (Number.isFinite(v) ? formatLength(v, kind().unit) : "");
  const floor = () => props.min ?? (props.signed ? Number.NEGATIVE_INFINITY : 0);
  const mustBePositive = () => !props.signed && props.min === undefined;
  const shown = () => format(props.value);
  const [draft, setDraft] = createSignal(() => shown());
  const [error, setError] = createSignal<string | undefined>(undefined);
  const range = () =>
    sliderRange(kind(), Number.isFinite(props.value) ? props.value : 0, {
      signed: props.signed,
      ...props.limit,
    });
  let previewing = false;
  let previewValue = 0;
  let input: HTMLInputElement | undefined;
  const current = () =>
    previewing ? previewValue : Number.isFinite(props.value) ? props.value : 0;

  const preview = (v: number) => {
    previewing = true;
    previewValue = v;
    props.onPreview?.(v);
  };
  const endPreview = (commit: boolean) => {
    if (!previewing) return;
    previewing = false;
    if (commit) props.onCommit(previewValue);
    else props.onCancel?.();
  };

  const commitText = () => {
    const text = (input?.value ?? draft()).trim();
    const parsed = parseLength(text, kind().unit);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    if (mustBePositive() ? parsed.value <= 0 : parsed.value < floor()) {
      setError(mustBePositive() ? "Must be greater than zero" : "Out of range");
      return;
    }
    setError(undefined);
    if (!(Math.abs(parsed.value - props.value) <= 1e-12) && text !== shown())
      props.onCommit(parsed.value);
    else setDraft(shown());
  };
  const revert = () => {
    setError(undefined);
    setDraft(shown());
    if (input) input.value = shown();
  };

  // ---- Arrows: click steps once, hold repeats with acceleration -----------------------------
  let timer: ReturnType<typeof setTimeout> | undefined;
  let repeats = 0;
  const arrowLimit = (v: number) =>
    clampValue(
      v,
      Math.max(floor(), props.limit?.min ?? Number.NEGATIVE_INFINITY),
      props.limit?.max ?? Number.POSITIVE_INFINITY,
    );
  const arrowStart = (direction: 1 | -1, big: boolean) => {
    const step = () => {
      const from = current();
      let next = arrowLimit(stepValue(from, kind().arrow, direction, big));
      if (mustBePositive() && next <= 0) next = from;
      preview(next);
    };
    step();
    repeats = 0;
    const again = () => {
      timer = setTimeout(() => {
        step();
        repeats++;
        again();
      }, repeatDelay(repeats));
    };
    again();
  };
  const arrowEnd = () => {
    clearTimeout(timer);
    timer = undefined;
    endPreview(true);
  };

  // ---- Wheel: steps, committed once the wheel stops ----------------------------
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  onSettled(() => {
    const el = input;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (props.disabled || document.activeElement !== el) return;
      e.preventDefault();
      const from = current();
      const next = arrowLimit(stepValue(from, kind().arrow, e.deltaY < 0 ? 1 : -1, e.shiftKey));
      if (mustBePositive() && next <= 0) return;
      preview(next);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => endPreview(true), 400);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
      clearTimeout(wheelTimer);
      endPreview(false);
    };
  });

  return (
    <div class={["measure", { disabled: props.disabled ?? false }]}>
      <div class="measure-row">
        <input
          ref={(el) => (input = el)}
          class={["measure-text", { invalid: !!error() }]}
          type="text"
          inputmode="text"
          spellcheck={false}
          placeholder={Number.isFinite(props.value) ? undefined : "mixed"}
          aria-label={props.label}
          aria-invalid={error() ? "true" : undefined}
          aria-description={error()}
          data-tip={error() ?? `${props.label}. A plain number is in ${kind().unit}.`}
          disabled={props.disabled}
          value={draft()}
          onInput={(e) => {
            setDraft(e.currentTarget.value);
            if (error()) setError(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commitText();
              e.preventDefault();
            } else if (e.key === "Escape") {
              revert();
              e.currentTarget.blur();
              e.preventDefault();
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              arrowStart(e.key === "ArrowUp" ? 1 : -1, e.shiftKey);
              arrowEnd();
              e.preventDefault();
            }
          }}
          onBlur={() => (error() ? revert() : commitText())}
        />
        <span class="measure-unit" aria-hidden="true">
          {kind().unit === "feet" ? "ft" : "in"}
        </span>
        <div class="measure-arrows">
          <button
            type="button"
            tabindex="-1"
            aria-label={`Increase ${props.label}`}
            data-tip="Step up (Shift: ×10)"
            disabled={props.disabled}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              arrowStart(1, e.shiftKey);
            }}
            onPointerUp={arrowEnd}
            onPointerCancel={arrowEnd}
          >
            ▲
          </button>
          <button
            type="button"
            tabindex="-1"
            aria-label={`Decrease ${props.label}`}
            data-tip="Step down (Shift: ×10)"
            disabled={props.disabled}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              arrowStart(-1, e.shiftKey);
            }}
            onPointerUp={arrowEnd}
            onPointerCancel={arrowEnd}
          >
            ▼
          </button>
        </div>
        <Show when={props.quickPicks?.length}>
          <select
            class="measure-picks"
            aria-label={`${props.label}: usual sizes`}
            data-tip="Usual sizes"
            disabled={props.disabled}
            onChange={(e) => {
              const v = Number(e.currentTarget.value);
              e.currentTarget.selectedIndex = 0;
              if (Number.isFinite(v) && Math.abs(v - props.value) > 1e-12) props.onCommit(v);
            }}
          >
            <option value="">Sizes</option>
            <For each={props.quickPicks ?? []}>
              {(p) => <option value={String(p.value)}>{p.label ?? format(p.value)}</option>}
            </For>
          </select>
        </Show>
      </div>
      <Show when={props.slider ?? true}>
        <input
          class="measure-slider"
          type="range"
          aria-label={`${props.label} slider`}
          min={String(range().min)}
          max={String(range().max)}
          step="any"
          disabled={props.disabled}
          value={String(props.value)}
          onInput={(e) => {
            const r = range();
            const v = clampValue(
              snapToStep(Number(e.currentTarget.value), kind().stop),
              r.min,
              r.max,
            );
            if (mustBePositive() && v <= 0) return;
            preview(v);
          }}
          onChange={() => endPreview(true)}
          onKeyUp={() => endPreview(true)}
        />
      </Show>
    </div>
  );
}
