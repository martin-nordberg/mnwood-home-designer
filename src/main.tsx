// Copied from Emmenwood Designer, src/main.tsx at 9e81b76, and changed.
import { render } from "@solidjs/web";
import { App } from "./app/App.tsx";
import { createPrefsStore, loadPrefs } from "./app/prefs.ts";
import { startPwa } from "./app/pwa.ts";
import { createSession } from "./app/session.ts";
import { showTheme } from "./app/theme.ts";
import { ignorePenHold } from "./input/pointer.ts";
import "./app/theme.css";
import "./ui/shell/shell.css";
import "./ui/chrome.css";
import "./ui/properties/properties.css";
import "./ui/tree/tree.css";
import "./ui/status/status.css";
import "./ui/viewport/viewport.css";
import "./plan/plan.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
const params = new URLSearchParams(location.search);
const trial = params.get("trial");
if (trial) {
  // Phase 0's test pages. They go once their results are built into the app.
  void import("./trials/index.ts").then((t) => t.startTrial(trial, root));
} else {
  const prefs = createPrefsStore(await loadPrefs());
  showTheme(prefs.current().theme); // before anything is drawn
  const asked = params.get("demo");
  const demo =
    asked === "house"
      ? (await import("./app/demo.ts")).demoHouse()
      : asked === "large"
        ? (await import("./trials/fullSize.ts")).fullSizeDesign()
        : undefined;
  const session = createSession(prefs, demo);
  render(() => <App session={session} />, root);
  ignorePenHold(window);
  startPwa();
}
