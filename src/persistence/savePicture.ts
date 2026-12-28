/** Saves pictures where the user says [OUT-02]. */

/** Letters, digits and spaces: what every system takes in a file's name. */
export const fileName = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} ,_-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim() || "Plan";

/**
 * Asks where one picture goes, and then makes it. Several go to the downloads folder, since Chrome
 * would ask for each. Returns how many were saved.
 */
export async function savePictures(
  pictures: readonly { name: string; make: () => Promise<Blob> }[],
): Promise<number> {
  const [only] = pictures;
  if (only && pictures.length === 1 && "showSaveFilePicker" in window) {
    let handle: FileSystemFileHandle;
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: `${fileName(only.name)}.png`,
        types: [{ description: "PNG picture", accept: { "image/png": [".png"] } }],
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return 0;
      throw e;
    }
    const w = await handle.createWritable();
    await w.write(await only.make());
    await w.close();
    return 1;
  }
  for (const p of pictures) {
    const url = URL.createObjectURL(await p.make());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName(p.name)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return pictures.length;
}
