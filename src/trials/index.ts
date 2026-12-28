/** Test pages for what the design had to find out, opened with `?trial=<name>`. */

const TRIALS: Record<string, (root: HTMLElement) => unknown> = {
  house: async (root) => (await import("./houseTrial.ts")).houseTrial(root),
  plan: async (root) => (await import("./planTrial.tsx")).planTrial(root),
  print: async (root) => (await import("./printTrial.tsx")).printTrial(root),
  solids: async (root) => (await import("./solidsTrial.ts")).solidsTrial(root),
  roofs: async (root) => (await import("./roofTrial.ts")).roofTrial(root),
};

export function startTrial(name: string, root: HTMLElement) {
  const start = TRIALS[name];
  if (start) return start(root);
  root.textContent = `There is no trial called "${name}". Try: ${Object.keys(TRIALS).join(", ")}.`;
}
