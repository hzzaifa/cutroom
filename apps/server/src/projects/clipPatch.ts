import type { ClipPatch } from "@cutroom/contracts/operations";
import {
  KEYFRAME_PROPERTIES,
  type AssetKind,
  type Clip,
  type ClipType,
  type Keyframe,
  type KeyframeProperty,
  type Keyframes,
} from "@cutroom/contracts/project";
import { findAsset, type OpenProject } from "./openProject.ts";
import { requireNumber, roundTime, snapToFrame } from "./values.ts";

type FieldRule = "any" | "merge" | [min: number, max: number];

/** Every field a clip can have: free, merged key by key, or a number in a range. */
const FIELD_RULES: Record<Exclude<keyof Clip, "id" | "type">, FieldRule> = {
  name: "any",
  src: "any",
  asset: "any",
  x: [-2e4, 2e4],
  y: [-2e4, 2e4],
  w: [1, 2e4],
  h: [1, 2e4],
  scale: [0, 100],
  rotation: [-1e5, 1e5],
  opacity: [0, 1],
  fit: "any",
  radius: [0, 1e4],
  blend: "any",
  filter: "any",
  props: "merge",
  keyframes: "merge",
  style: "merge",
  text: "any",
  reveal: "any",
  enter: "any",
  exit: "any",
  volume: [0, 4],
  muted: "any",
  fadeIn: [0, 600],
  fadeOut: [0, 600],
  speed: [0.1, 10],
  in: [0, 1e5],
  start: [0, 36_000],
  dur: [0, 36_000],
  track: "any",
  fill: "any",
};

/** Agents send these along with the fields to change. They are not fields. */
const IGNORED = new Set(["id", "type", "op", "ripple"]);

const MEDIA_FOR_CLIP: Partial<Record<ClipType, AssetKind[]>> = {
  audio: ["audio", "video"],
  video: ["video"],
  image: ["image"],
  film: ["film"],
};

/** Changes a clip, then checks that it still makes sense in its project. */
export function patchClip(project: OpenProject, clip: Clip, patch: ClipPatch): void {
  const fields = clip as unknown as Record<string, unknown>;
  for (const [name, value] of Object.entries(patch)) {
    if (!IGNORED.has(name) && value !== undefined) patchField(fields, name, value);
  }
  if (clip.keyframes) clip.keyframes = checkKeyframes(clip.keyframes);
  checkSource(project, clip);

  const { fps } = project.data;
  clip.start = snapToFrame(clip.start, fps);
  clip.dur = Math.max(roundTime(1 / fps), snapToFrame(clip.dur, fps));
  if (clip.in) clip.in = roundTime(clip.in);
  else delete clip.in;
}

function patchField(fields: Record<string, unknown>, name: string, value: unknown): void {
  const rule = (FIELD_RULES as Record<string, FieldRule | undefined>)[name];
  if (!rule) {
    throw new Error(`Clips have no "${name}". Fields: ${Object.keys(FIELD_RULES).join(", ")}.`);
  }
  if (value === null) delete fields[name];
  else if (rule === "merge") mergeField(fields, name, value);
  else if (rule === "any") fields[name] = value;
  else fields[name] = requireNumber(value, name, ...rule);
}

function mergeField(fields: Record<string, unknown>, name: string, value: unknown): void {
  if (typeof value !== "object") throw new Error(`"${name}" must be an object.`);
  const merged = { ...(fields[name] as Record<string, unknown> | undefined) };
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const isEmptyList = Array.isArray(entry) && !entry.length;
    if (entry === null || (name === "keyframes" && isEmptyList)) delete merged[key];
    else merged[key] = entry;
  }
  if (Object.keys(merged).length) fields[name] = merged;
  else delete fields[name];
}

function checkKeyframes(keyframes: Keyframes): Keyframes {
  const checked: Keyframes = {};
  for (const [property, frames] of Object.entries(keyframes)) {
    if (!KEYFRAME_PROPERTIES.includes(property as KeyframeProperty)) {
      throw new Error(`Keyframes work on ${KEYFRAME_PROPERTIES.join(", ")}, not "${property}".`);
    }
    checked[property as KeyframeProperty] = frames
      .map(({ t, v, ease }): Keyframe => ({
        t: roundTime(requireNumber(t, "keyframe t", 0)),
        v: requireNumber(v, "keyframe v"),
        ...(ease ? { ease } : {}),
      }))
      .toSorted((a, b) => a.t - b.t);
  }
  return checked;
}

function checkSource(project: OpenProject, clip: Clip): void {
  if (clip.type === "scene" && !project.scenes[clip.src ?? ""]) {
    const names = Object.keys(project.scenes).join(", ") || "none";
    throw new Error(`No scene called "${clip.src}". Scenes here: ${names}.`);
  }
  const allowed = MEDIA_FOR_CLIP[clip.type];
  if (!allowed) return;

  const asset = findAsset(project.data, clip.asset);
  if (!asset) throw new Error(`No media called "${clip.asset}". Import it first.`);
  if (!allowed.includes(asset.kind)) {
    throw new Error(`"${asset.name}" is ${asset.kind}, it can't be used as a ${clip.type} clip.`);
  }
  clip.asset = asset.id;
  if (!asset.dur || clip.type === "image") return;
  /* A clip can't play past the end of its file. */
  clip.in = Math.min(clip.in || 0, Math.max(0, asset.dur - 1 / project.data.fps));
  clip.dur = Math.min(clip.dur, (asset.dur - clip.in) / (clip.speed || 1));
}
