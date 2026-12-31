import type { ClipPatch } from "@cutroom/contracts/operations";
import type { Clip, Keyframe, KeyframeProperty, Keyframes } from "@cutroom/contracts/project";
import { editor, frameLength } from "../editor/state.ts";
import { timeInClip } from "./viewport.ts";

/** Keyframes sit on frames. */
export const keyframeTime = (clip: Clip): number =>
  Math.round(timeInClip(clip) * editor.project.fps) / editor.project.fps;

/** The position of the keyframe at the playhead, or -1. */
export const findKeyframe = (clip: Clip, property: KeyframeProperty): number => {
  const time = timeInClip(clip);
  const frames = clip.keyframes?.[property] ?? [];
  return frames.findIndex((frame) => Math.abs(frame.t - time) < frameLength() / 2);
};

/** Writes values where they count at this moment: into the keyframes when a property has them. */
export function keyframedPatch(
  clip: Clip,
  values: Partial<Record<KeyframeProperty, number>>,
): ClipPatch {
  const patch: ClipPatch = {};
  const keyframes: Keyframes = {};
  for (const [name, value] of Object.entries(values)) {
    const property = name as KeyframeProperty;
    const frames = clip.keyframes?.[property];
    if (frames?.length) keyframes[property] = setKeyframe(clip, property, frames, value);
    else patch[property] = value;
  }
  if (Object.keys(keyframes).length) patch.keyframes = keyframes;
  return patch;
}

function setKeyframe(
  clip: Clip,
  property: KeyframeProperty,
  frames: Keyframe[],
  v: number,
): Keyframe[] {
  const index = findKeyframe(clip, property);
  const changed =
    index < 0
      ? [...frames, { t: keyframeTime(clip), v }]
      : frames.map((frame, position) => (position === index ? { ...frame, v } : frame));
  return changed.toSorted((a, b) => a.t - b.t);
}
