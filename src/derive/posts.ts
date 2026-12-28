/** Glazed walls have a post at least this often (inches) [WALL-12]. */
export const POST_SPACING = 48;
export const POST_WIDTH = 3.5;

/** Distances along a glazed stretch to the middles of its posts, its ends included. */
export function postsAlong(length: number): number[] {
  if (length < POST_WIDTH * 2) return [length / 2];
  const bays = Math.max(1, Math.ceil((length - POST_WIDTH) / POST_SPACING));
  return Array.from(
    { length: bays + 1 },
    (_, i) => POST_WIDTH / 2 + (i * (length - POST_WIDTH)) / bays,
  );
}
