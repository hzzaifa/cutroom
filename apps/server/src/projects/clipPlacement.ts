import type { Clip, ProjectData, Track, TrackKind } from "@cutroom/contracts/project";
import { clipEnd } from "./openProject.ts";
import { createId, SAME_TIME } from "./values.ts";

export const trackKindOf = (clip: Pick<Clip, "type">): TrackKind =>
  clip.type === "audio" ? "audio" : "visual";

export const findTrack = (data: ProjectData, reference: string | undefined): Track | undefined =>
  data.tracks.find(({ id, name }) => id === reference || name === reference);

/**
 * Settles a clip on a track. Two clips never share a moment on one track: a clip that doesn't fit
 * moves to the nearest free track in front of it, or to a new one.
 */
export function placeClip(data: ProjectData, clip: Clip, { isNew = false } = {}): void {
  const { tracks } = data;
  const kind = trackKindOf(clip);
  const wanted = findTrack(data, clip.track);
  if (wanted?.kind === kind) {
    clip.track = wanted.id;
    if (isFree(data, wanted, clip)) return;
  }
  const origin = wanted?.kind === kind ? tracks.indexOf(wanted) : defaultIndex(data, kind, isNew);
  const free = candidates(tracks, kind, origin).find((track) => isFree(data, track, clip));
  clip.track = (free ?? addTrackFor(data, kind)).id;
}

function isFree(data: ProjectData, track: Track, clip: Clip): boolean {
  if (track.locked) return false;
  return !data.clips.some(
    (other) =>
      other !== clip &&
      other.track === track.id &&
      other.start < clipEnd(clip) - SAME_TIME &&
      clip.start < clipEnd(other) - SAME_TIME,
  );
}

/** A new picture starts at the back, where the main story is. */
function defaultIndex({ tracks }: ProjectData, kind: TrackKind, isNew: boolean): number {
  const isKind = (track: Track) => track.kind === kind;
  return isNew && kind === "visual" ? tracks.findLastIndex(isKind) : tracks.findIndex(isKind);
}

/** Pictures only move towards the front, so that they are never hidden by what they overlap. */
function candidates(tracks: Track[], kind: TrackKind, origin: number): Track[] {
  if (kind === "audio") return tracks.filter((track) => track.kind === "audio");
  return tracks
    .slice(0, origin + 1)
    .filter((track) => track.kind === "visual")
    .toReversed();
}

function addTrackFor({ tracks }: ProjectData, kind: TrackKind): Track {
  const number = tracks.filter((track) => track.kind === kind).length + 1;
  const name = kind === "audio" ? `Audio ${number}` : `Layer ${number}`;
  const track: Track = { id: createId("t"), name, kind };
  if (kind === "audio") tracks.push(track);
  else {
    const front = tracks.findIndex((other) => other.kind === "visual");
    tracks.splice(Math.max(0, front), 0, track);
  }
  return track;
}
