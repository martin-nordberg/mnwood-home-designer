/** Turns drawings into PNG pictures [OUT-01, OUT-02]. */

import { type JSX, render } from "@solidjs/web";
import { flush } from "solid-js";
import css from "./plan.css?inline";

/**
 * Draws an SVG into a picture of the given width in pixels. An SVG that's drawn as an image can't
 * see the page's styles, so it takes the plan's along. `size` is its size in CSS pixels.
 */
export async function svgPicture(
  body: () => JSX.Element,
  size: readonly [number, number],
  pixels: number,
): Promise<Blob> {
  const host = document.createElement("div");
  const dispose = render(body, host);
  flush();
  const svg = host.querySelector("svg");
  if (!svg) throw new Error("Nothing to draw");
  const font = getComputedStyle(document.body).fontFamily;
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  // Lines don't grow with the drawing, so theirs are made wider here: as wide as on paper.
  const grown = css.replace(
    /(stroke-width|stroke-dasharray):([^;}]+)/g,
    (_, name: string, widths: string) =>
      `${name}:${widths.replace(/[\d.]+/g, (n) => String(Number(n) * (pixels / size[0])))}`,
  );
  style.textContent = `${grown}\n.plan { font-family: ${font}; }`;
  svg.prepend(style);
  svg.setAttribute("width", String(size[0]));
  svg.setAttribute("height", String(size[1]));
  svg.removeAttribute("style");
  const text = new XMLSerializer().serializeToString(svg);
  dispose();
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(pixels);
    canvas.height = Math.round((pixels * size[1]) / size[0]);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasPicture(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const canvasPicture = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("The picture is too large to make."))),
      "image/png",
    ),
  );
