import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { EYE } from "../../src/app/walker.ts";
import { drive } from "../tools/drive.ts";

const UP = 108;

function start() {
  const d = drive(demoHouse());
  const { walker, place } = d.session;
  const wait = (ms: number) => {
    for (let t = 0; t < ms; t += 16) walker.tick(16);
    flush();
  };
  expect(walker.start()).toBe(true);
  flush();
  const at = () => walker.at() as NonNullable<ReturnType<typeof walker.at>>;
  return { ...d, walker, wait, at, house: place().buildingId as string };
}

describe("walking through the house [VIEW-06, VIEW-12]", () => {
  test("it starts inside the front door, looking in, at eye height", () => {
    const { at } = start();
    expect(at().x).toBeCloseTo(20 * 12, -1);
    expect(at().y).toBeGreaterThan(40);
    expect(at().y).toBeLessThan(60);
    expect(at().z).toBeCloseTo(EYE, 0);
    expect(at().yaw).toBeCloseTo(Math.PI / 2);
  });

  test("a click goes there, turning the way one goes, and the doors open on the way", () => {
    const { walker, wait, at, house } = start();
    expect(walker.goTo([32 * 12, 6 * 12], 0)).toBe(true);
    let open = 0;
    for (let i = 0; i < 60; i++) {
      wait(100);
      open = Math.max(open, walker.doors().get(`${house}/first/o12`) ?? 0);
    }
    expect(Math.hypot(at().x - 384, at().y - 72)).toBeLessThan(6);
    expect(Math.cos(at().yaw)).toBeGreaterThan(0.5);
    expect(open).toBe(1);
    // It's closed again behind us.
    expect(walker.doors().get(`${house}/first/o12`)).toBeUndefined();
    walker.goThrough(house, "first", "o12");
    wait(4000);
    expect(at().x).toBeLessThan(24 * 12);
  });

  test("upstairs, the level shown follows", () => {
    const { walker, wait, at, session } = start();
    expect(walker.goTo([32 * 12, 9 * 12], UP)).toBe(true);
    wait(8000);
    expect(at().z).toBeCloseTo(UP + EYE, 0);
    expect(session.place().levelId).toBe("second");
    const { level } = session.place();
    expect(level?.name).toBe("Second floor");
  });

  test("keys walk and turn, a drag looks around, and there's a limit to looking up", () => {
    const { walker, wait, at } = start();
    walker.press("ahead", true);
    wait(1000);
    const moved = at().y;
    expect(moved).toBeGreaterThan(80);
    walker.press("ahead", false);
    wait(300);
    expect(at().y).toBeCloseTo(moved, 0);
    walker.press("turnRight", true);
    wait(500);
    walker.releaseKeys();
    expect(at().yaw).toBeLessThan(1);
    walker.look(0, 10000);
    walker.tick(16);
    flush();
    expect(at().pitch).toBeLessThan(1.4);
  });

  test("the small plan puts you elsewhere, and an edit doesn't lose you", () => {
    const { walker, wait, at, session, house } = start();
    expect(walker.jump(house, "second", [8 * 12, 7 * 12])).toBe(true);
    flush();
    expect(at()).toMatchObject({ building: house, level: "second" });
    session.store.dispatch(
      { id: "t", label: () => "", apply: (d) => void Object.assign(d.meta, { notes: "x" }) },
      undefined,
    );
    wait(100);
    expect(at().z).toBeCloseTo(UP + EYE, 0);
    walker.stop();
    flush();
    expect(walker.at()).toBeUndefined();
    expect(walker.tick(16)).toBe(false);
  });

  test("there's nowhere to walk without a room", () => {
    const d = drive();
    expect(d.session.walker.start()).toBe(false);
  });
});
