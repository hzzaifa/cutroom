import type { Clip, KeyframeProperty } from "@cutroom/contracts/project";
import { easings } from "./easing.ts";

export const KEYFRAME_DEFAULTS: Record<KeyframeProperty, number> = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
};

/** A clip's value `time` seconds after its start: from its keyframes when it has them. */
export function valueAt(clip: Clip, property: KeyframeProperty, time: number): number {
  const frames = clip.keyframes?.[property];
  const first = frames?.[0];
  if (!frames || !first) return clip[property] ?? KEYFRAME_DEFAULTS[property];
  if (time <= first.t) return first.v;

  let previous = first;
  for (const next of frames.slice(1)) {
    if (time < next.t) {
      const progress = (time - previous.t) / (next.t - previous.t);
      const ease = easings[next.ease ?? "inOut"] ?? easings.inOut;
      return previous.v + (next.v - previous.v) * ease(progress);
    }
    previous = next;
  }
  return previous.v;
}
