import { describe, expect, test } from "vitest";
import type { Clip, ProjectData, Track } from "@cutroom/contracts/project";
import { placeClip } from "./clipPlacement.ts";

const FRONT: Track = { id: "front", name: "Front", kind: "visual" };
const BACK: Track = { id: "back", name: "Back", kind: "visual" };
const SOUND: Track = { id: "sound", name: "Sound", kind: "audio" };

const clip = (id: string, track: string, start: number, dur = 1): Clip => ({
  ...{ id, track, start, dur },
  type: track === "sound" ? "audio" : "text",
  name: id,
});

const project = (...clips: Clip[]): ProjectData =>
  ({ tracks: [FRONT, BACK, SOUND].map((track) => ({ ...track })), clips }) as ProjectData;

function place(data: ProjectData, added: Clip, options?: { isNew: boolean }): string {
  data.clips.push(added);
  placeClip(data, added, options);
  return data.tracks.find(({ id }) => id === added.track)?.name ?? "";
}

describe("placeClip", () => {
  test("keeps the track when there is room, also right next to another clip", () => {
    expect(place(project(clip("a", "back", 0)), clip("b", "back", 1))).toBe("Back");
  });

  test("goes one track to the front when it would overlap", () => {
    expect(place(project(clip("a", "back", 0)), clip("b", "back", 0.5))).toBe("Front");
  });

  test("makes a new track in front when all are taken", () => {
    const data = project(clip("a", "back", 0), clip("b", "front", 0));
    expect(place(data, clip("c", "back", 0.5))).toBe("Layer 3");
    expect(data.tracks[0]?.name).toBe("Layer 3");
  });

  test("stays off locked tracks", () => {
    const data = project();
    data.tracks = data.tracks.map((track) => ({ ...track, locked: track.id === "back" }));
    expect(place(data, clip("a", "back", 0))).toBe("Front");
  });

  test("never puts sound on a picture track", () => {
    expect(place(project(), { ...clip("a", "front", 0), type: "audio" })).toBe("Sound");
  });

  test("starts new pictures at the back", () => {
    expect(place(project(), clip("a", "", 0), { isNew: true })).toBe("Back");
  });
});
