/** Paper sizes and drawing scales [OUT-01, OUT-06]. Sizes are inches, wide side first. */

export const PAPERS = [
  { id: "letter", name: "Letter", size: [11, 8.5] },
  { id: "tabloid", name: "Tabloid", size: [17, 11] },
  { id: "arch-c", name: "18″ × 24″", size: [24, 18] },
  { id: "arch-d", name: "24″ × 36″", size: [36, 24] },
] as const;
export type PaperId = (typeof PAPERS)[number]["id"];

export const paper = (id: PaperId) => PAPERS.find((p) => p.id === id) ?? PAPERS[0];

/** Inches on paper for a foot of the building. */
export const SCALES = [1 / 32, 1 / 16, 1 / 8, 3 / 16, 1 / 4, 3 / 8, 1 / 2, 1] as const;
