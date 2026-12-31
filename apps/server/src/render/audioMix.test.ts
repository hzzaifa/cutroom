import { describe, expect, test } from "vitest";
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import { buildAudioMix } from "./audioMix.ts";

const sound = (changes: Partial<Clip>): Clip => ({
  ...{ id: "a", type: "audio", track: "t", name: "a", asset: "s", start: 1, dur: 2 },
  ...changes,
});

const project = (...clips: Clip[]) =>
  ({
    tracks: [{ id: "t", name: "Sound", kind: "audio" }],
    assets: [{ id: "s", kind: "audio", name: "s", file: "s.wav", dur: 10 }],
    clips,
  }) as unknown as ProjectData;

const mix = (clip: Partial<Clip>, from = 0, to = 4) =>
  buildAudioMix(project(sound(clip)), { from, to }, () => "s.wav");

describe("buildAudioMix", () => {
  test("is null when nothing can be heard", () => {
    expect(mix({ muted: true })).toBeNull();
    expect(mix({}, 3.5, 4)).toBeNull();
  });

  test("starts the clip at its time", () => {
    expect(mix({})?.filter).toContain("adelay=1000:all=1");
  });

  test("cuts the clip when the export starts in the middle of it", () => {
    const filter = mix({}, 2, 4)?.filter;
    expect(filter).toContain("atrim=1:2");
    expect(filter).toContain("adelay=0:all=1");
  });

  test("reads as much of the file as a fast clip needs", () => {
    expect(mix({ in: 0.5, speed: 2 })?.inputs).toEqual([
      ...["-ss", "0.5", "-t", "4.05", "-i", "s.wav"],
    ]);
  });
});
