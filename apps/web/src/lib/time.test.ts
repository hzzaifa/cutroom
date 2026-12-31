import { expect, test } from "vitest";
import { formatTime, roundTo } from "./time.ts";

test("a time shows minutes, seconds and frames", () => {
  expect(formatTime(0, 30)).toBe("0:00:00");
  expect(formatTime(7.4, 30)).toBe("0:07:12");
  expect(formatTime(61, 24)).toBe("1:01:00");
});

test("the last frame of a second doesn't become frame 30", () => {
  expect(formatTime(29 / 30, 30)).toBe("0:00:29");
  expect(formatTime(0.9999, 30)).toBe("0:01:00");
});

test("rounding leaves no long tail of digits", () => {
  expect(roundTo(0.1 + 0.2, 3)).toBe(0.3);
});
