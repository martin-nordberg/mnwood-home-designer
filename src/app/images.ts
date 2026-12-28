/** Reads a picture for tracing: made smaller if it's huge, and kept as WebP [FILE-07]. */

import type { Asset } from "../model/types.ts";

/** The most pixels on its longer side. */
export const MAX_SIDE = 4096;

/** The size it's kept at. */
export function fitSize(width: number, height: number): [number, number] {
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  return [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
}

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export async function readImage(file: File): Promise<Asset> {
  const image = await createImageBitmap(file);
  const [width, height] = fitSize(image.width, image.height);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  // Drawings are often see-through PNGs with black lines.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  image.close();
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.85 });
  return { name: file.name, width, height, data: await dataUrl(blob) };
}

/** Lets the user choose a picture. Nothing if they don't. */
export function chooseImage(): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => resolve(input.files?.[0]);
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}
