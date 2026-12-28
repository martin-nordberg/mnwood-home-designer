// Copied from Emmenwood Designer, scripts/release.ts at 9e81b76, and changed.
/**
 * Stamp a release: the version is the local time as YY.MM.DD.HH.mm (26.12.26.13.18). Writes it
 * to src/model/version.ts and package.json, commits "Release <version>" and makes the annotated
 * tag v<version>. Pushing and deploying stay separate steps.
 *
 *   mise run release [message]   # the message goes in the tag; --dry only prints the version
 *
 * RELEASE_TRAILER, if set, is appended to the commit message (a Co-Authored-By line).
 */

import { $ } from "bun";

/** Where the app keeps its version. */
export const VERSION_FILE = "src/model/version.ts";
const VERSION = /APP_VERSION = "[^"]*"/;

export function stampVersion(source: string, version: string): string {
  if (!VERSION.test(source)) throw new Error(`No APP_VERSION in ${VERSION_FILE}`);
  return source.replace(VERSION, `APP_VERSION = "${version}"`);
}

export function releaseVersion(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return [d.getFullYear() % 100, d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]
    .map(two)
    .join(".");
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  const version = releaseVersion(new Date());
  if (args.includes("--dry")) {
    console.log(version);
    process.exit(0);
  }
  if ((await $`git status --porcelain`.text()).trim()) {
    console.error("Commit or stash your changes first: a release is cut from a clean tree.");
    process.exit(1);
  }
  const root = new URL("..", import.meta.url);
  const versionFile = new URL(VERSION_FILE, root);
  await Bun.write(versionFile, stampVersion(await Bun.file(versionFile).text(), version));
  const pkgFile = new URL("package.json", root);
  const pkg = await Bun.file(pkgFile).text();
  await Bun.write(pkgFile, pkg.replace(/"version": "[^"]*"/, `"version": "${version}"`));

  const message = args.join(" ") || `Release ${version}`;
  await $`git add ${VERSION_FILE} package.json`;
  const trailer = process.env.RELEASE_TRAILER;
  await $`git commit -m ${`Release ${version}${trailer ? `\n\n${trailer}` : ""}`}`;
  await $`git tag -a ${`v${version}`} -m ${message}`;
  console.log(`Tagged v${version}. Push with: git push origin main v${version}`);
}
