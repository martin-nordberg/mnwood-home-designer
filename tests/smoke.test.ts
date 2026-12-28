import { expect, test } from "bun:test";
import { releaseVersion } from "../scripts/release.ts";
import { APP_NAME } from "../src/app/version.ts";

test("the app is named", () => {
  expect(APP_NAME).toBe("Emmenwood Home Designer");
});

test("releases are numbered by the local time [DEV-01]", () => {
  expect(releaseVersion(new Date(2026, 11, 28, 9, 5))).toBe("26.12.28.09.05");
});
