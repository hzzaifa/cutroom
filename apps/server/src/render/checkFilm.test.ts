import type { Clip, ProjectData } from "@cutroom/contracts/project";
import { expect, test } from "vitest";
import { checkTexts, checkTimeline, chooseSampleTimes } from "./checkFilm.ts";

const makeText = (id: string, start: number, dur: number, text = "Hi"): Clip => ({
  ...{ id, type: "text", name: id, track: "t" },
  ...{ start, dur, text },
});
const project = (clips: Clip[]): ProjectData => ({
  ...{ name: "p", width: 1000, height: 1000, fps: 30, background: "#000", duration: 6 },
  tracks: [{ id: "t", name: "Main", kind: "visual" }],
  ...{ clips, assets: [], notes: [], markers: [] },
});

test("empty moments and texts that are too brief are found", () => {
  const long = "far too many words to read in one single second";
  const problems = checkTimeline(project([makeText("a", 0, 2), makeText("b", 3, 1, long)]));
  expect(problems).toEqual([
    expect.stringContaining("from 2s to 3s"),
    expect.stringContaining("from 4s to 6s"),
    expect.stringContaining("too short to read 10 words"),
  ]);
});

test("long films are sampled evenly", () => {
  const clips = Array.from({ length: 100 }, (_, index) => makeText(`c${index}`, index, 1));
  const times = chooseSampleTimes(project(clips));
  expect(times.length).toBeLessThanOrEqual(41);
  expect(times.at(-1)).toBeGreaterThan(95);
});

test("a text may arrive from outside, but not stay there", () => {
  const textAt = (x: number) => ({
    ...{ clip: "a", text: "Hi", size: 50 },
    box: [x, 10, 100, 50] as const,
  });
  const frame = { width: 1000, height: 1000 };
  const arriving = [textAt(-50), textAt(100)].map((text, time) => ({ time, texts: [text] }));
  expect(checkTexts(frame, arriving).problems).toEqual([]);
  const outside = [textAt(-50), textAt(-40)].map((text, time) => ({ time, texts: [text] }));
  expect(checkTexts(frame, outside).problems).toHaveLength(1);
});
