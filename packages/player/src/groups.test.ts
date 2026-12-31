import type { Clip } from "@cutroom/contracts/project";
import { expect, test } from "vitest";
import { groupsOf, timeInside } from "./groups.ts";

const makeClip = (id: string, fields: Partial<Clip> = {}): Clip => ({
  id,
  type: "group",
  name: id,
  track: "t",
  start: 2,
  dur: 4,
  ...fields,
});

test("groups are found from the inside out, also when they go in a circle", () => {
  const outer = makeClip("outer");
  const inner = makeClip("inner", { group: "outer" });
  const clip = makeClip("clip", { type: "text", group: "inner" });
  expect(groupsOf({ clips: [clip, inner, outer] }, clip)).toEqual([inner, outer]);
  const loop = makeClip("loop", { group: "loop" });
  expect(groupsOf({ clips: [loop] }, loop).length).toBeLessThan(100);
});

test("a group's time bends the time of what is in it", () => {
  expect(timeInside(makeClip("a"), 3)).toBe(3);
  expect(timeInside(makeClip("a", { time: 1.5 }), 5)).toBe(3.5);
});
