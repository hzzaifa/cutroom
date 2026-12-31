import type { Clip, Keyframe, KeyframeProperty } from "@cutroom/contracts/project";
import { easingOf } from "./easing.ts";

export const KEYFRAME_DEFAULTS: Record<KeyframeProperty, number> = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  scaleX: 1,
  scaleY: 1,
  tiltX: 0,
  tiltY: 0,
  skew: 0,
  blur: 0,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  glow: 0,
  grain: 0,
  split: 0,
  warp: 0,
  maskX: 0,
  maskY: 0,
  maskW: 0,
  maskH: 0,
  volume: 1,
  time: 0,
};

/** Whether the clip says anything about a property. */
export const hasValue = (clip: Clip, property: KeyframeProperty): boolean =>
  clip[property] !== undefined || Boolean(clip.keyframes?.[property]?.length);

/** A clip's value `time` seconds after its start: from its keyframes when it has them. */
export function valueAt(clip: Clip, property: KeyframeProperty, time: number): number {
  const frames = clip.keyframes?.[property];
  const first = frames?.[0];
  if (!frames || !first) return clip[property] ?? KEYFRAME_DEFAULTS[property];
  const wanted = clip.loop ? loopTime(frames, time, clip.loop) : time;
  if (wanted <= first.t) return first.v;

  let previous = first;
  for (const next of frames.slice(1)) {
    if (wanted < next.t) {
      const progress = (wanted - previous.t) / (next.t - previous.t);
      return previous.v + (next.v - previous.v) * easingOf(next.ease)(progress);
    }
    previous = next;
  }
  return previous.v;
}

/** The time between the first and the last keyframe that a later time repeats. */
function loopTime(frames: Keyframe[], time: number, loop: NonNullable<Clip["loop"]>): number {
  const from = frames[0]?.t ?? 0;
  const length = (frames.at(-1)?.t ?? 0) - from;
  if (time <= from + length || length <= 0) return time;
  const passed = (time - from) / length;
  const isBackwards = loop === "pingpong" && Math.floor(passed) % 2 === 1;
  const progress = passed % 1;
  return from + length * (isBackwards ? 1 - progress : progress);
}
