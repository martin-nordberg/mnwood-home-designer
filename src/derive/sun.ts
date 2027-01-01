/** Where the sun is [VIEW-10]: by the day, the time by the sun, the latitude and north. */

const RAD = Math.PI / 180;

export interface Sun {
  /** Toward it, in the site's coordinates. */
  dir: [number, number, number];
  /** Over the horizon, in degrees. */
  altitude: number;
  /** From north, clockwise, in degrees. */
  azimuth: number;
}

/** What the sun is asked for: the day of the year, and the hour from 0 to 24. */
export interface SunTime {
  day: number;
  hour: number;
}

/** The 21st of each month: seasons turn then. */
export const SUN_DAYS = [
  ["January", 21],
  ["February", 52],
  ["March", 80],
  ["April", 111],
  ["May", 141],
  ["June", 172],
  ["July", 202],
  ["August", 233],
  ["September", 264],
  ["October", 294],
  ["November", 325],
  ["December", 355],
] as const;

/** An afternoon in early fall, when shadows are neither short nor long. */
export const SUN_START: SunTime = { day: 264, hour: 14.5 };

export function sunAt(
  { day, hour }: SunTime,
  { latitude, north }: { latitude: number; north: number },
): Sun {
  const tilt = -23.44 * RAD * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const turn = (hour - 12) * 15 * RAD;
  const lat = latitude * RAD;
  // To the east, to the north and up.
  const e = -Math.cos(tilt) * Math.sin(turn);
  const n = Math.sin(tilt) * Math.cos(lat) - Math.cos(tilt) * Math.cos(turn) * Math.sin(lat);
  const up = Math.sin(tilt) * Math.sin(lat) + Math.cos(tilt) * Math.cos(turn) * Math.cos(lat);
  // North is that far counter-clockwise from +Y, and east is to its right.
  const [c, s] = [Math.cos(north * RAD), Math.sin(north * RAD)];
  return {
    dir: [e * c - n * s, e * s + n * c, up],
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / RAD,
    azimuth: (((Math.atan2(e, n) / RAD) % 360) + 360) % 360,
  };
}

/** When it comes up and goes down. Undefined where it stays up or down all day. */
export function sunHours(day: number, latitude: number): [number, number] | undefined {
  const tilt = -23.44 * RAD * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const c = -Math.tan(latitude * RAD) * Math.tan(tilt);
  if (Math.abs(c) >= 1) return undefined;
  const half = Math.acos(c) / RAD / 15;
  return [12 - half, 12 + half];
}

/** "2:30 pm". */
export function formatHour(hour: number): string {
  const m = Math.round(hour * 60);
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
