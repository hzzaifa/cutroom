import { describe, expect, test } from "vitest";
import { parseRange, resolveInside } from "./sendFile.ts";

describe("parseRange", () => {
  test.each([
    [undefined, null],
    ["bytes=-", null],
    ["bytes=0-9", { start: 0, end: 9 }],
    ["bytes=90-", { start: 90, end: 99 }],
    ["bytes=90-500", { start: 90, end: 99 }],
    ["bytes=-10", { start: 90, end: 99 }],
    ["bytes=100-", "invalid"],
  ])("%s", (header, expected) => {
    expect(parseRange(header, 100)).toEqual(expected);
  });
});

describe("resolveInside", () => {
  test("allows files in the folder", () => {
    expect(resolveInside("/media", "a/b.png")).toBe("/media/a/b.png");
  });

  test.each(["../secret", "/etc/passwd", "a/../../media-2/b"])("refuses %s", (file) => {
    expect(() => resolveInside("/media", file)).toThrow("outside the folder");
  });
});
