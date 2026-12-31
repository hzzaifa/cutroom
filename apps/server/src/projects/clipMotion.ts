/** Checks the controls that animate, mask and combine clips. */
import type { ClipPatch } from "@cutroom/contracts/operations";
import {
  EASING_NAMES,
  KEYFRAME_PROPERTIES,
  type Clip,
  type ClipType,
  type Keyframe,
  type KeyframeProperty,
  type Keyframes,
  type ProjectData,
  type Wiggle,
} from "@cutroom/contracts/project";
import { hasValue } from "@cutroom/player/keyframes";
import { requireNumber, roundTime } from "./values.ts";

export type Range = [min: number, max: number];

/** What an agent or a person can animate, and how far each may go. */
export const ANIMATED: Record<KeyframeProperty, Range> = {
  x: [-2e4, 2e4],
  y: [-2e4, 2e4],
  scale: [0, 100],
  rotation: [-1e5, 1e5],
  opacity: [0, 1],
  scaleX: [-100, 100],
  scaleY: [-100, 100],
  tiltX: [-3600, 3600],
  tiltY: [-3600, 3600],
  skew: [-80, 80],
  blur: [0, 400],
  brightness: [0, 10],
  contrast: [0, 10],
  saturation: [0, 10],
  hue: [-3600, 3600],
  glow: [0, 400],
  grain: [0, 1],
  split: [-400, 400],
  warp: [0, 1000],
  maskX: [-2e4, 2e4],
  maskY: [-2e4, 2e4],
  maskW: [0, 2e4],
  maskH: [0, 2e4],
  volume: [0, 4],
  time: [0, 1e5],
};

/** Clips that can show any second of what they play. */
const HAS_TIME = new Set<ClipType>(["scene", "film", "video", "group"]);

export function checkKeyframes(keyframes: Keyframes): Keyframes {
  const checked: Keyframes = {};
  for (const [property, frames] of Object.entries(keyframes)) {
    if (!KEYFRAME_PROPERTIES.includes(property as KeyframeProperty)) {
      throw new Error(`Keyframes work on ${KEYFRAME_PROPERTIES.join(", ")}, not "${property}".`);
    }
    checked[property as KeyframeProperty] = frames
      .map(({ t, v, ease }): Keyframe => ({
        t: roundTime(requireNumber(t, "keyframe t", 0)),
        v: requireNumber(v, `${property} keyframe v`, ...ANIMATED[property as KeyframeProperty]),
        ...(ease ? { ease: checkEase(ease) } : {}),
      }))
      .toSorted((a, b) => a.t - b.t);
  }
  return checked;
}

function checkEase(ease: NonNullable<Keyframe["ease"]>): NonNullable<Keyframe["ease"]> {
  if (Array.isArray(ease)) {
    if (ease.length !== 4) throw new Error("A curve is four numbers: [x1, y1, x2, y2].");
    const [x1, y1, x2, y2] = ease;
    return [
      requireNumber(x1, "ease x1", 0, 1),
      requireNumber(y1, "ease y1", -5, 5),
      requireNumber(x2, "ease x2", 0, 1),
      requireNumber(y2, "ease y2", -5, 5),
    ];
  }
  if (EASING_NAMES.includes(ease)) return ease;
  throw new Error(`Ease is ${EASING_NAMES.join(", ")} or [x1, y1, x2, y2], not "${String(ease)}".`);
}

const requireOneOf = (value: unknown, field: string, options: readonly string[]): void => {
  if (value === undefined || options.includes(value as string)) return;
  throw new Error(`"${field}" is ${options.join(" or ")}.`);
};

const WIGGLE_RANGES: Record<keyof Wiggle, Range> = {
  x: [0, 2000],
  y: [0, 2000],
  rotation: [0, 360],
  scale: [0, 1],
  speed: [0, 30],
  seed: [0, 1000],
};

/** Controls that only make sense together with other things in the project. */
export function checkMotion(data: ProjectData, clip: Clip, patch: ClipPatch): void {
  requireOneOf(clip.loop, "loop", ["cycle", "pingpong"]);
  if (clip.mask) {
    clip.mask.shape ??= "rect";
    requireOneOf(clip.mask.shape, "mask.shape", ["rect", "ellipse", "path"]);
    if (clip.mask.shape === "path" && !clip.mask.path) {
      throw new Error("A path mask needs mask.path: SVG path data, in pixels from the centre.");
    }
    if (clip.mask.feather !== undefined) requireNumber(clip.mask.feather, "mask.feather", 0, 4000);
  }
  for (const [name, value] of Object.entries(clip.wiggle ?? {})) {
    const range = (WIGGLE_RANGES as Record<string, Range | undefined>)[name];
    if (!range) throw new Error(`Wiggle takes ${Object.keys(WIGGLE_RANGES).join(", ")}.`);
    requireNumber(value, `wiggle.${name}`, ...range);
  }
  if (clip.key) {
    const { color, tolerance = 0, softness = 0 } = clip.key;
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("key.color is a colour like #00b140.");
    requireNumber(tolerance, "key.tolerance", 0, 1);
    requireNumber(softness, "key.softness", 0, 1);
  }
  if (clip.adjust && clip.type !== "shape") {
    throw new Error("Only a shape can adjust what is behind it: add one with adjust: true.");
  }
  if (hasValue(clip, "time") && !HAS_TIME.has(clip.type)) {
    throw new Error(`"time" works on ${[...HAS_TIME].join(", ")}, not on ${clip.type}.`);
  }
  if (patch.parent) checkLink(data, clip, "parent");
  if (patch.group) {
    checkLink(data, clip, "group");
    if (data.clips.find(({ id }) => id === clip.group)?.type !== "group") {
      throw new Error(`"${clip.group}" is not a group. Add a clip with type "group" first.`);
    }
  }
}

/** A clip can follow another one, or be in it, but not in a circle. */
function checkLink({ clips }: ProjectData, clip: Clip, field: "parent" | "group"): void {
  const seen = new Set([clip.id]);
  for (let next = clip[field]; next;) {
    const other = clips.find(({ id }) => id === next);
    if (!other) throw new Error(`No clip with id "${next}" for "${field}".`);
    if (seen.has(other.id)) throw new Error(`"${field}" can't go in a circle.`);
    seen.add(other.id);
    next = other[field];
  }
}
