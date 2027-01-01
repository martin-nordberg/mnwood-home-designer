import { expect, test } from "bun:test";
import { Glob } from "bun";

test("no element has a title of the browser's own: tooltips are data-tip [UI-07]", async () => {
  const found: string[] = [];
  const root = `${import.meta.dir}/../../src/ui`;
  for (const file of new Glob("**/*.tsx").scanSync(root)) {
    const text = await Bun.file(`${root}/${file}`).text();
    // Components such as Section may have a title, which they show as a heading.
    for (const at of text.matchAll(/\stitle=["{]/g)) {
      const tag = [...text.slice(0, at.index + 1).matchAll(/<([A-Za-z]+)\s/g)].at(-1)?.[1] ?? "";
      if (/^[a-z]/.test(tag)) found.push(`${file}: ${tag}`);
    }
    // The printed card in help.tsx is a page of its own, and Tooltip.tsx only mentions it.
    if (!["dialogs/help.tsx", "Tooltip.tsx"].includes(file) && /<title>/.test(text))
      found.push(`${file}: <title>`);
  }
  expect(found).toEqual([]);
});
