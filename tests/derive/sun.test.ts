/** The sun by day, time, latitude and north [VIEW-10]. */

import { describe, expect, test } from "bun:test";
import { formatHour, sunAt, sunHours } from "../../src/derive/sun.ts";

const place = { latitude: 42, north: 0 };

describe("the sun", () => {
  test("at noon it's in the south, and high by the season", () => {
    for (const [day, high] of [
      [80, 48],
      [172, 71.4],
      [355, 24.6],
    ] as const) {
      const s = sunAt({ day, hour: 12 }, place);
      expect(Math.abs(s.altitude - high)).toBeLessThan(1);
      expect(s.azimuth).toBeCloseTo(180, 5);
      // The front of a house looks along -Y, to the south.
      expect(s.dir[1]).toBeLessThan(0);
    }
  });

  test("it comes up in the east and goes down in the west", () => {
    const [morning, evening] = [8, 16].map((hour) => sunAt({ day: 80, hour }, place));
    expect(morning?.dir[0]).toBeGreaterThan(0.5);
    expect(evening?.dir[0]).toBeLessThan(-0.5);
    expect(morning?.altitude).toBeCloseTo(evening?.altitude as number, 5);
  });

  test("it's on the horizon at the hours it says", () => {
    for (const day of [20, 111, 172, 300])
      for (const hour of sunHours(day, 42) as [number, number])
        expect(sunAt({ day, hour }, place).altitude).toBeCloseTo(0, 5);
    expect(sunHours(172, 80)).toBeUndefined();
  });

  test("north turns all of it", () => {
    const t = { day: 200, hour: 15 };
    const [a, b] = [sunAt(t, place), sunAt(t, { ...place, north: 90 })];
    // North is to the left on the plan now, so what was along +Y is along -X.
    expect(b.dir[0]).toBeCloseTo(-a.dir[1], 9);
    expect(b.dir[1]).toBeCloseTo(a.dir[0], 9);
    expect(b.azimuth).toBeCloseTo(a.azimuth, 9);
  });

  test("times read as on a clock", () => {
    expect([0, 9.25, 12, 14.5].map(formatHour)).toEqual([
      "12:00 am",
      "9:15 am",
      "12:00 pm",
      "2:30 pm",
    ]);
  });
});
