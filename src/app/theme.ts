/** Shows the chosen theme [UI-02]. */

import type { ThemeChoice } from "./prefs.ts";

export type Theme = "dark" | "light";

const query = () => window.matchMedia("(prefers-color-scheme: light)");

export const resolveTheme = (choice: ThemeChoice, systemIsLight: boolean): Theme =>
  choice === "system" ? (systemIsLight ? "light" : "dark") : choice;

/** Applies the theme to the page and the window frame, and says which it was. */
export function showTheme(choice: ThemeChoice): Theme {
  const theme = resolveTheme(choice, query().matches);
  const root = document.documentElement;
  root.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--surface").trim());
  return theme;
}

/** Calls back when the computer switches between light and dark. */
export function onSystemTheme(change: () => void): () => void {
  const q = query();
  q.addEventListener("change", change);
  return () => q.removeEventListener("change", change);
}
