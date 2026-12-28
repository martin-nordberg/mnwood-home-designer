import { render } from "@solidjs/web";
import { App } from "./app/App.tsx";
import { startPwa } from "./app/pwa.ts";
import "./app/theme.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
const trial = new URLSearchParams(location.search).get("trial");
if (trial) {
  // Phase 0's test pages. They go once their results are built into the app.
  void import("./trials/index.ts").then((t) => t.startTrial(trial, root));
} else {
  render(() => <App />, root);
  startPwa();
}
