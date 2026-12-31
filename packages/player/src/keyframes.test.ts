import type { Clip } from "@cutroom/contracts/project";
import { expect, test } from "vitest";
import { bezier, easings } from "./easing.ts";
import { valueAt } from "./keyframes.ts";
import { wiggleAt } from "./wiggle.ts";

const clip: Clip = { id: "c", type: "shape", name: "c", track: "t", start: 0, dur: 9 };

test("every ease starts at 0 and ends at 1", () => {
  for (const ease of [...Object.values(easings), bezier([0.16, 1, 0.3, 1])]) {
    expect(ease(0)).toBeCloseTo(0, 2);
    expect(ease(1)).toBeCloseTo(1, 5);
  }
});

test("a curve is the one that CSS draws", () => {
  const ease = bezier([0.25, 0.1, 0.25, 1]);
  expect(ease(0.5)).toBeCloseTo(0.8024, 3);
});

test("keyframes repeat, and turn around", () => {
  const x = [
    { t: 0, v: 0 },
    { t: 2, v: 100, ease: "linear" as const },
  ];
  expect(valueAt({ ...clip, keyframes: { x } }, "x", 5)).toBe(100);
  expect(valueAt({ ...clip, keyframes: { x }, loop: "cycle" }, "x", 5)).toBeCloseTo(50);
  expect(valueAt({ ...clip, keyframes: { x }, loop: "pingpong" }, "x", 2.5)).toBeCloseTo(75);
});

test("wiggle stays in its range and doesn't jump at a cut", () => {
  const shaky: Clip = { ...clip, wiggle: { x: 10, speed: 5 } };
  for (let time = 0; time < 9; time += 0.1) {
    expect(Math.abs(wiggleAt(shaky, time).x)).toBeLessThanOrEqual(10);
  }
  expect(wiggleAt(shaky, 3)).toEqual(wiggleAt({ ...shaky, start: 3 }, 0));
});
