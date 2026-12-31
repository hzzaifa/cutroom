import type { ClipInput } from "@cutroom/contracts/operations";
import {
  CLIP_TYPES,
  type Clip,
  type ClipType,
  type Keyframe,
  type Keyframes,
  type ProjectData,
} from "@cutroom/contracts/project";
import { patchClip } from "../clipPatch.ts";
import { findTrack, placeClip, trackKindOf } from "../clipPlacement.ts";
import { clipEnd, findAsset, requireClip, type OpenProject } from "../openProject.ts";
import { createId, roundTime, SAME_TIME, snapToFrame } from "../values.ts";
import type { EditContext, Handlers } from "./handler.ts";

const DEFAULT_SECONDS = 3;

/** Clips that play a source from some point, so that a cut has to move that point. */
const PLAYS_SOURCE = new Set<ClipType>(["scene", "video", "film", "audio"]);

type ClipOperations =
  | "addClip"
  | "updateClip"
  | "moveClips"
  | "deleteClips"
  | "splitClip"
  | "duplicateClip";

export const clipHandlers: Handlers<ClipOperations> = {
  addClip({ project, touched }, { clip: input }) {
    const clip = createClip(project, input);
    placeClip(project.data, clip, { isNew: true });
    project.data.clips.push(clip);
    touched.add(clip.id);
    return clip;
  },

  updateClip(context, { id, patch, ripple }) {
    const { project, touched } = context;
    const { data } = project;
    const clip = requireClip(project, id);
    const before = { start: clip.start, dur: clip.dur, track: clip.track, end: clipEnd(clip) };
    patchClip(project, clip, patch);

    const growth = clipEnd(clip) - before.end;
    if (ripple && Math.abs(growth) >= SAME_TIME) {
      for (const other of data.clips) {
        if (other === clip || other.start < before.end - SAME_TIME) continue;
        other.start = snapToFrame(Math.max(0, other.start + growth), data.fps);
        touched.add(other.id);
      }
    }
    const moved =
      clip.start !== before.start || clip.dur !== before.dur || clip.track !== before.track;
    if (moved) placeClip(data, clip);
    moveContents(context, clip, clip.start - before.start, []);
    touched.add(clip.id);
    return clip;
  },

  /** Moves all clips first and settles them after, so that they don't get in each other's way. */
  moveClips(context, { moves }) {
    const { project, touched } = context;
    const starts = new Map(project.data.clips.map((clip) => [clip.id, clip.start]));
    const clips = moves.map(({ id, start, track }) => {
      const clip = requireClip(project, id);
      patchClip(project, clip, track ? { start, track } : { start });
      touched.add(clip.id);
      return clip;
    });
    for (const clip of clips) {
      placeClip(project.data, clip);
      moveContents(context, clip, clip.start - (starts.get(clip.id) ?? 0), clips);
    }
    return clips;
  },

  deleteClips({ project }, { ids, ripple }) {
    const { data } = project;
    const deleted = ids.map((id) => requireClip(project, id));
    data.clips = data.clips.filter((clip) => !deleted.includes(clip));
    for (const clip of data.clips) {
      if (ids.includes(clip.parent ?? "")) delete clip.parent;
      if (ids.includes(clip.group ?? "")) delete clip.group;
    }
    if (ripple) {
      for (const gap of deleted.toSorted((a, b) => b.start - a.start)) {
        for (const clip of data.clips) {
          if (clip.start < clipEnd(gap) - SAME_TIME) continue;
          clip.start = snapToFrame(clip.start - gap.dur, data.fps);
        }
      }
    }
    return deleted.length;
  },

  splitClip({ project, touched }, { id, t }) {
    const first = requireClip(project, id);
    if (first.loop) throw new Error(`"${first.name}" repeats its keyframes, so it can't be cut.`);
    if (first.type === "group") throw new Error("Groups can't be cut. Cut the clips in it.");
    const at = snapToFrame(t, project.data.fps);
    if (at <= first.start + SAME_TIME || at >= clipEnd(first) - SAME_TIME) {
      const range = `${first.start}s to ${roundTime(clipEnd(first))}s`;
      throw new Error(`${at}s is not inside "${first.name}" (${range}).`);
    }
    const offset = at - first.start;
    const second: Clip = {
      ...structuredClone(first),
      id: createId("c"),
      start: at,
      dur: roundTime(first.dur - offset),
    };
    if (PLAYS_SOURCE.has(first.type)) {
      second.in = roundTime((first.in || 0) + offset * (first.speed || 1));
    }
    if (second.keyframes) second.keyframes = shiftKeyframes(second.keyframes, offset);
    first.dur = roundTime(offset);
    /* The cut itself has no entrance, exit or fade. */
    delete first.exit;
    delete first.fadeOut;
    delete second.enter;
    delete second.fadeIn;
    project.data.clips.push(second);
    touched.add(first.id).add(second.id);
    return second;
  },

  duplicateClip({ project, touched }, { id, start, patch }) {
    const copy: Clip = { ...structuredClone(requireClip(project, id)), id: createId("c") };
    copy.start = snapToFrame(start ?? clipEnd(copy), project.data.fps);
    if (patch) patchClip(project, copy, patch);
    project.data.clips.push(copy);
    placeClip(project.data, copy);
    touched.add(copy.id);
    return copy;
  },
};

/** What is in a group goes where the group goes. */
function moveContents(context: EditContext, group: Clip, by: number, handled: Clip[]): void {
  if (group.type !== "group" || !by) return;
  const { data } = context.project;
  for (const clip of data.clips) {
    if (clip.group !== group.id || handled.includes(clip)) continue;
    clip.start = Math.max(0, snapToFrame(clip.start + by, data.fps));
    placeClip(data, clip);
    context.touched.add(clip.id);
    moveContents(context, clip, by, handled);
  }
}

function createClip(project: OpenProject, input: ClipInput): Clip {
  const asset = input.asset ? findAsset(project.data, input.asset) : undefined;
  const type = input.type ?? guessType(input, asset?.kind);
  if (!CLIP_TYPES.includes(type as ClipType)) {
    throw new Error(`Clip "type" must be one of ${CLIP_TYPES.join(", ")}.`);
  }
  const clip: Clip = {
    id: createId("c"),
    type: type as ClipType,
    name: input.name || guessName(input, type as ClipType, asset?.name),
    track: input.track ?? "",
    start: 0,
    dur: DEFAULT_SECONDS,
  };
  if (asset?.dur && type !== "image") {
    clip.dur = Math.max(0.05, (asset.dur - (input.in || 0)) / (input.speed || 1));
  }
  const start = input.start ?? endOfTrack(project.data, clip);
  patchClip(project, clip, { ...input, start });
  if (type === "text") clip.text ??= "Text";
  return clip;
}

function guessType(input: ClipInput, assetKind: string | undefined): string | undefined {
  if (input.src) return "scene";
  return input.text != null ? "text" : assetKind;
}

function guessName(input: ClipInput, type: ClipType, assetName: string | undefined): string {
  if (type === "scene") return input.src ?? type;
  if (type === "text")
    return (
      String(input.text ?? "")
        .split("\n")[0]
        ?.slice(0, 30) || type
    );
  return assetName?.replace(/\.\w+$/, "") || type;
}

/** Where a clip without a start goes: after the last one on its track. Sound starts at zero. */
function endOfTrack(data: ProjectData, clip: Clip): number {
  const kind = trackKindOf(clip);
  if (kind === "audio") return 0;
  const track = findTrack(data, clip.track) ?? data.tracks.findLast((other) => other.kind === kind);
  const ends = data.clips.filter((other) => other.track === track?.id).map(clipEnd);
  return Math.max(0, ...ends);
}

/** Keyframes for what is left after `offset`. The last one before it now holds at zero. */
function shiftKeyframes(keyframes: Keyframes, offset: number): Keyframes {
  const shift = (frames: Keyframe[]) =>
    frames
      .map((frame) => ({ ...frame, t: roundTime(frame.t - offset) }))
      .filter((frame, index, all) => frame.t >= 0 || (all[index + 1]?.t ?? Infinity) > 0)
      .map((frame) => ({ ...frame, t: Math.max(0, frame.t) }));
  return Object.fromEntries(
    Object.entries(keyframes).map(([property, frames]) => [property, shift(frames)]),
  );
}
