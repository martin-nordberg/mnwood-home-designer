import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { isPristineDesign } from "../../src/app/files.ts";
import { newDesign, wrapFile } from "../../src/model/factory.ts";
import { type JsonObject, migrate } from "../../src/model/migrations/index.ts";
import { decodeFile, encodeFile, isGzip } from "../../src/persistence/codec.ts";

const file = wrapFile(demoHouse(), new Date("2026-12-28T12:00:00Z"));
const utf8 = (s: string) => new TextEncoder().encode(s);

describe("files [FILE-01, FILE-02]", () => {
  test("a design survives a save, as readable JSON", async () => {
    const bytes = await encodeFile(file);
    expect(new TextDecoder().decode(bytes)).toStartWith('{\n  "format": "mnhd"');
    const r = await decodeFile(bytes);
    expect(r.ok && r.file).toEqual(file);
    expect(file.design.meta.modified).toBe("2026-12-28T12:00:00.000Z");
  });

  test("large files are compressed, and open the same way", async () => {
    const plain = await encodeFile(file);
    const packed = await encodeFile(file, 1000);
    expect(isGzip(packed)).toBe(true);
    expect(packed.length).toBeLessThan(plain.length / 5);
    const r = await decodeFile(packed);
    expect(r.ok && r.file).toEqual(file);
  });

  test("a newer file says to update the app", async () => {
    const r = await decodeFile(
      utf8(JSON.stringify({ ...file, formatVersion: 99, appVersion: "9.0.0" })),
    );
    expect(!r.ok && r.message).toContain("newer version of Emmenwood Home Designer (9.0.0)");
  });

  test("a damaged file names the bad field", async () => {
    const bad = structuredClone(file);
    const id = bad.design.variantOrder[0] as string;
    (bad.design.variants[id] as { site: { north: unknown } }).site.north = "up";
    const r = await decodeFile(utf8(JSON.stringify(bad)));
    expect(!r.ok && r.details.join()).toContain(`design.variants.${id}.site.north`);
  });

  test("other files are refused without throwing", async () => {
    for (const bytes of [
      utf8("not json"),
      utf8('{"format":"mnwd","formatVersion":1,"appVersion":"1"}'),
      new Uint8Array([0x1f, 0x8b, 1, 2, 3]),
      new Uint8Array([0xff, 0xfe, 0xfd]),
      new Uint8Array(),
    ])
      expect((await decodeFile(bytes)).ok).toBe(false);
  });
});

describe("migrations [FILE-02]", () => {
  const v1: JsonObject = { formatVersion: 1, a: 1 };
  test("run one step at a time, in order", () => {
    const steps = {
      1: (f: JsonObject) => ({ ...f, b: "from 1" }),
      2: (f: JsonObject) => ({ ...f, c: `after ${f.b}` }),
    };
    expect(migrate(v1, steps, 3)).toEqual({
      ok: true,
      from: 1,
      file: { formatVersion: 3, a: 1, b: "from 1", c: "after from 1" },
    });
  });
  test("a missing step or version is an error", () => {
    expect(migrate(v1, {}, 2).ok).toBe(false);
    expect(migrate({ formatVersion: "1" }).ok).toBe(false);
  });
});

test("only an untouched, empty design may be replaced by an opened file [FILE-03]", () => {
  expect(isPristineDesign(newDesign(), false, false)).toBe(true);
  expect(isPristineDesign(newDesign(), true, false)).toBe(false);
  expect(isPristineDesign(newDesign(), false, true)).toBe(false);
  expect(isPristineDesign(demoHouse(), false, false)).toBe(false);
});
