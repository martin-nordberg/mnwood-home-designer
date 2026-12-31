/** Saves pictures and lists where the user says [OUT-02, OUT-03]. */

/** Letters, digits and spaces: what every system takes in a file's name. */
export const fileName = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} ,_-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim() || "Plan";

export interface FileKind {
  description: string;
  type: `${string}/${string}`;
  extension: `.${string}`;
}
const PNG: FileKind = { description: "PNG picture", type: "image/png", extension: ".png" };

export const savePictures = (pictures: Parameters<typeof saveFiles>[0]) => saveFiles(pictures, PNG);

/**
 * Asks where one file goes, and then makes it. Several go to the downloads folder, since Chrome
 * would ask for each. Returns how many were saved.
 */
export async function saveFiles(
  files: readonly { name: string; make: () => Promise<Blob> }[],
  { description, type, extension }: FileKind,
): Promise<number> {
  const [only] = files;
  if (only && files.length === 1 && "showSaveFilePicker" in window) {
    let handle: FileSystemFileHandle;
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: `${fileName(only.name)}${extension}`,
        types: [{ description, accept: { [type]: [extension] } }],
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
  for (const p of files) {
    const url = URL.createObjectURL(await p.make());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName(p.name)}${extension}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return files.length;
}
