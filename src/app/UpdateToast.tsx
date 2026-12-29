// Copied from Emmenwood Designer, src/app/UpdateToast.tsx at 9e81b76, and changed.
import { Show } from "solid-js";
import {
  applyUpdate,
  dismissOfflineReady,
  dismissUpdate,
  offlineReady,
  updateReady,
} from "./pwa.ts";

/** Toast offering to reload when a new version is ready [ARCH-06]. */
export function UpdateToast() {
  return (
    <div class="toasts app-toasts">
      <Show when={updateReady()}>
        <div class="toast" role="status">
          <span>A new version of Emmenwood Home Designer is ready.</span>
          <button type="button" class="primary" onClick={() => applyUpdate()}>
            Reload to update
          </button>
          <button type="button" onClick={() => dismissUpdate()}>
            Later
          </button>
        </div>
      </Show>
      <Show when={offlineReady() && !updateReady()}>
        <div class="toast" role="status">
          <span>Ready to work offline.</span>
          <button type="button" onClick={() => dismissOfflineReady()}>
            OK
          </button>
        </div>
      </Show>
    </div>
  );
}
