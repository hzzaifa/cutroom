import type { Clip } from "@cutroom/contracts/project";
import { describe, expect, it } from "vitest";
import { computePose } from "./pose.ts";
import { valueAt } from "./keyframes.ts";
import { createRandom, randomAt } from "./random.ts";
import { computeBoxSize } from "./views/fitBox.ts";

const FRAME = { width: 1000, height: 1000 };
const clip = (fields: Partial<Clip> = {}): Clip => ({
  id: "c",
  type: "shape",
  name: "",
  track: "t",
  start: 0,
  dur: 2,
  ...fields,
});

describe("valueAt", () => {
  const moving = clip({
    keyframes: {
      x: [
        { t: 0.5, v: 0 },
        { t: 1.5, v: 100, ease: "linear" },
      ],
    },
  });

  it("holds the first and last keyframe outside their range", () => {
    expect(valueAt(moving, "x", 0)).toBe(0);
    expect(valueAt(moving, "x", 2)).toBe(100);
  });

  it("moves between keyframes", () => {
    expect(valueAt(moving, "x", 1)).toBe(50);
  });

  it("falls back to the clip's own value, then to the default", () => {
    expect(valueAt(clip({ scale: 2 }), "scale", 1)).toBe(2);
    expect(valueAt(clip(), "scale", 1)).toBe(1);
  });
});

describe("computePose", () => {
  it("leaves a clip alone once it has arrived", () => {
    const pose = computePose(clip({ enter: { type: "rise", dur: 0.5 } }), 0.5, FRAME);
    expect(pose).toMatchObject({ x: 0, y: 0, opacity: 1 });
  });

  it("starts an entrance away from its place, and ends an exit there", () => {
    const both = clip({ enter: { type: "rise" }, exit: { type: "rise" } });
    expect(computePose(both, 0, FRAME)).toMatchObject({ y: 60, opacity: 0 });
    expect(computePose(both, 2, FRAME)).toMatchObject({ y: -60, opacity: 0 });
  });

  it("never fades a wipe", () => {
    const pose = computePose(clip({ enter: { type: "wipe" } }), 0, FRAME);
    expect(pose).toMatchObject({ opacity: 1, clipPath: "inset(0 100% 0 0)" });
  });
});

describe("computeBoxSize", () => {
  const photo = { w: 200, h: 100 };
  const image = (fields: Partial<Clip> = {}) => clip({ type: "image", ...fields });

  it("fits the whole picture in the frame, or covers it", () => {
    expect(computeBoxSize(image(), FRAME, photo)).toEqual({ width: 1000, height: 500 });
    expect(computeBoxSize(image({ fit: "cover" }), FRAME, photo)).toEqual(FRAME);
  });

  it("keeps the proportions when only one side is set", () => {
    expect(computeBoxSize(image({ w: 400 }), FRAME, photo)).toEqual({ width: 400, height: 200 });
    expect(computeBoxSize(image({ h: 400 }), FRAME, photo)).toEqual({ width: 800, height: 400 });
  });

  it("gives a shape its own width and height", () => {
    const size = computeBoxSize(clip({ w: 30 }), FRAME, { w: 400, h: 400 });
    expect(size).toEqual({ width: 30, height: 400 });
  });
});

describe("random", () => {
  it("repeats itself for the same seed", () => {
    const [a, b] = [createRandom(1), createRandom(1)];
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("stays between 0 and 1", () => {
    for (let n = -50; n < 50; n++) {
      expect(randomAt(n)).toBeGreaterThanOrEqual(0);
      expect(randomAt(n)).toBeLessThan(1);
    }
  });
});
