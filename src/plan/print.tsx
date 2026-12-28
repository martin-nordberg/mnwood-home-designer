// Copied from Emmenwood Designer, src/ui/sheets/print.tsx at 9e81b76, and changed.
/**
 * Prints pages through the browser's own dialog, which also saves PDFs [OUT-06]. Each page is an
 * SVG sized in inches on paper of its own size, so it comes out to scale at 100%.
 */

import { type JSX, render } from "@solidjs/web";
import { For } from "solid-js";

export interface PrintPage {
  /** Width and height of the paper, in inches. */
  size: readonly [number, number];
  body: () => JSX.Element;
}

const ROOT_ID = "print-root";

/** Puts the pages in place for printing. Returns a function that takes them away. */
export function mountPages(pages: readonly PrintPage[]): () => void {
  document.getElementById(ROOT_ID)?.remove();
  const root = document.createElement("div");
  root.id = ROOT_ID;
  const style = document.createElement("style");
  const sizes = [...new Set(pages.map((p) => p.size.join("x")))];
  style.textContent = `${sizes
    .map((s, i) => `@page p${i} { size: ${s.replace("x", "in ")}in; margin: 0; }`)
    .join("\n")}
    #${ROOT_ID} { display: none; }
    @media print {
      body > :not(#${ROOT_ID}) { display: none !important; }
      html, body { height: auto; overflow: visible; background: #fff; }
      #${ROOT_ID} { display: block; }
      #${ROOT_ID} > div { break-after: page; overflow: hidden; }
      #${ROOT_ID} > div:last-of-type { break-after: auto; }
      * { print-color-adjust: exact; }
    }`;
  document.body.append(root);
  const dispose = render(
    () => (
      <For each={pages}>
        {(p) => (
          <div
            style={{
              page: `p${sizes.indexOf(p.size.join("x"))}`,
              width: `${p.size[0]}in`,
              height: `${p.size[1]}in`,
            }}
          >
            {p.body()}
          </div>
        )}
      </For>
    ),
    root,
  );
  root.append(style);
  return () => {
    dispose();
    root.remove();
  };
}

/** Opens the print dialog for the pages. */
export function printPages(pages: readonly PrintPage[]): void {
  const remove = mountPages(pages);
  window.addEventListener("afterprint", remove, { once: true });
  window.print();
}
