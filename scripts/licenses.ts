/**
 * Lists the licenses of every installed package and fails on one that doesn't fit Apache-2.0
 * [DEV-02]. Run: bun scripts/licenses.ts
 */
import { Glob } from "bun";

/** Licenses that may be combined with, or used to build, Apache-2.0 code. */
const OK =
  /^\(?(MIT|MIT-0|ISC|0BSD|BSD(-[23]-Clause)?|Apache-2\.0|BlueOak-1\.0\.0|CC0-1\.0|CC-BY-4\.0|Python-2\.0|Unlicense|WTFPL)\b/i;
/** Weak copyleft, unmodified and used only while building. */
const BUILD_ONLY = /^\(?(MPL-2\.0|LGPL)/i;

const root = new URL("../node_modules/", import.meta.url).pathname;
const counts = new Map<string, number>();
const bad: string[] = [];
for await (const file of new Glob("**/package.json").scan({ cwd: root, followSymlinks: false })) {
  const pkg = await Bun.file(root + file)
    .json()
    .catch(() => undefined);
  if (!pkg?.name || !pkg.version) continue;
  const license: string =
    typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "unknown");
  counts.set(license, (counts.get(license) ?? 0) + 1);
  const choices = license.replace(/[()]/g, "").split(/\s+OR\s+/i);
  if (choices.some((c) => OK.test(c))) continue;
  bad.push(
    `${BUILD_ONLY.test(license) ? "build-only? " : ""}${pkg.name}@${pkg.version}: ${license}`,
  );
}
for (const [license, n] of [...counts].sort((a, b) => b[1] - a[1])) console.log(n, license);
if (bad.length) {
  console.log("\nCheck these:");
  for (const b of new Set(bad)) console.log(" ", b);
}
process.exit(bad.some((b) => !b.startsWith("build-only?")) ? 1 : 0);
