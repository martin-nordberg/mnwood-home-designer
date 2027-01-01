// Copied from Emmenwood Designer, src/ui/icons.tsx at 9e81b76, and changed.
/** Small stroke icons (20 × 20) for the toolbar. Decorative: buttons carry their own labels. */

import type { JSX } from "@solidjs/web";

/** Made anew for each use: an element can only be in one place. */
const paths: Record<string, () => JSX.Element> = {
  save: () => <path d="M3 3h11l3 3v11H3zM6.5 3v4.5h6V3M6 17v-6h8v6" />,
  wall: () => <path d="M2 7h16v6H2zM7 7v6M13 7v6" />,
  room: () => <path d="M3 4h14v12H3zM5.5 6.5h9v7h-9z" />,
  door: () => <path d="M4 17V4M4 4a13 13 0 0 1 13 13M2 17h16" />,
  window: () => <path d="M2 8h16v4H2zM2 10h16M6 8v4M14 8v4" />,
  opening: () => <path d="M2 8h4v4H2zM14 8h4v4h-4z" />,
  stairs: () => <path d="M3 5h14v10H3zM6 5v10M9 5v10M12 5v10M15 5v10" />,
  fixture: () => <path d="M4 4h12v3H4zM5 7c0 6 2 9 5 9s5-3 5-9" />,
  cabinet: () => <path d="M3 4h14v13H3zM10 4v13M8 9v2M12 9v2" />,
  roofOff: () => <path d="M3 6l7-4 7 4M5 11h10v6H5zM10 7.5v2" />,
  dollhouse: () => <path d="M3 8v9h14V8M3 12.5h14M10 8v4.5M6 5.5l4-3.5 4 3.5" />,
  roof: () => <path d="M2 11l8-7 8 7M4.5 9.5V17h11V9.5" />,
  porch: () => <path d="M2 7l8-4 8 4M3 7.5h14M4.500 8v8M10 8v8M15.500 8v8M2 16.500h16" />,
  site: () => (
    <path d="M2 16c4-3 6 1 9-1s4-1 7-1M6 13V8M6 8a2.5 2.5 0 1 1 .1 0M13 12V9l2.5-2L18 9v3" />
  ),
  garden: () => (
    <path d="M10 18v-6M10 13c-4 0-6-2-6-4.500a3 3 0 0 1 2.300-3A3.800 3.800 0 0 1 10 2.500a3.800 3.800 0 0 1 3.700 3 3 3 0 0 1 2.300 3c0 2.500-2 4.500-6 4.500zM3 18h14" />
  ),
  paint: () => <path d="M4 3h11v5H4zM15 5h2v5h-7v3M8.7 13h2.6v5H8.7z" />,
  sun: () => (
    <>
      <circle cx="10" cy="10" r="3.6" />
      <path d="M10 2v2.4M10 15.6V18M2 10h2.4M15.6 10H18M4.3 4.3L6 6M14 14l1.7 1.7M15.7 4.3L14 6M6 14l-1.7 1.7" />
    </>
  ),
  walk: () => <path d="M10 3.4a1 1 0 1 1 0 .1M10 6v5l-3 6M10 11l3 6M6.5 9L10 7l3.5 2" />,
  route: () => (
    <path d="M5 17a2 2 0 1 1 .1 0M15 7a2 2 0 1 1 .1 0M7 15h5a2.500 2.500 0 0 0 0-5H8a2.500 2.500 0 0 1 0-5h5" />
  ),
  section: () => <path d="M3 5h14M3 15h14M10 2v16" stroke-dasharray="3 2" />,
  theme: () => (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" />
    </>
  ),
  eye: () => (
    <>
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
      <circle cx="10" cy="10" r="2.2" />
    </>
  ),
  eyeOff: () => <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10zM4 16L16 4" />,
  fit: () => (
    <>
      <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
      <rect x="7" y="7" width="6" height="6" />
    </>
  ),
  single: () => <rect x="3" y="4" width="14" height="12" />,
  side: () => (
    <>
      <rect x="3" y="4" width="14" height="12" />
      <path d="M10 4v12" />
    </>
  ),
  quad: () => (
    <>
      <rect x="3" y="4" width="14" height="12" />
      <path d="M10 4v12M3 10h14" />
    </>
  ),
  select: () => <path d="M5 3l10 6-4.5 1.2L13 16l-2 1-2.6-5.6L5 14z" />,
  move: () => (
    <path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5" />
  ),
  duplicate: () => (
    <>
      <rect x="3" y="3" width="10" height="10" />
      <rect x="7" y="7" width="10" height="10" />
    </>
  ),
  dimension: () => <path d="M3 6v8M17 6v8M3 10h14M3 10l3-2M3 10l3 2M17 10l-3-2M17 10l-3 2" />,
  furniture: () => <path d="M3 5h14v11H3zM3 8.5h14M10 5v3.5" />,
  note: () => <path d="M4 3h12v9l-4 5H4zM12 17v-5h4M7 7h6M7 10h4" />,
  measure: () => <path d="M2 13l11-11 5 5-11 11zM6 9l2 2M8.5 6.5l1.5 1.5M11 4l2 2" />,
  dims: () => <path d="M3 15h14M3 12v6M17 12v6M6 15l-3 0M5 3h10l-3 3M15 3l-3-3" />,
};

export function Icon(props: { name: string }) {
  return (
    <svg
      class="icon"
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linejoin="round"
      stroke-linecap="round"
    >
      {paths[props.name]?.() ?? <circle cx="10" cy="10" r="6" />}
    </svg>
  );
}
