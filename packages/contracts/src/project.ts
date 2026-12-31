/** The shape of a project, as saved in project.json and as sent to the editor. Times are in seconds. */

export const VISUAL_CLIP_TYPES = [
  "scene",
  "text",
  "image",
  "video",
  "film",
  "shape",
  "group",
] as const;
export const CLIP_TYPES = [...VISUAL_CLIP_TYPES, "audio"] as const;
export type ClipType = (typeof CLIP_TYPES)[number];

export const KEYFRAME_PROPERTIES = [
  ...["x", "y", "scale", "rotation", "opacity"],
  ...["scaleX", "scaleY", "tiltX", "tiltY", "skew"],
  ...["blur", "brightness", "contrast", "saturation", "hue"],
  ...["glow", "grain", "split", "warp"],
  ...["maskX", "maskY", "maskW", "maskH"],
  ...["volume", "time"],
] as const;
export type KeyframeProperty = (typeof KEYFRAME_PROPERTIES)[number];

export const TRANSITION_TYPES = [
  "fade",
  "rise",
  "drop",
  "left",
  "right",
  "pop",
  "blur",
  "wipe",
] as const;
export type TransitionType = (typeof TRANSITION_TYPES)[number];

export const EASING_NAMES = [
  "linear",
  "in",
  "out",
  "inOut",
  "back",
  "hold",
  "expo",
  "spring",
  "elastic",
  "bounce",
] as const;
export type EasingName = (typeof EASING_NAMES)[number];
/** x1, y1, x2, y2, as in CSS. */
export type BezierEasing = [number, number, number, number];
export type TrackKind = "visual" | "audio";
export type AssetKind = "video" | "audio" | "image" | "font" | "film";
export type PropValue = string | number;

export interface Keyframe {
  /** Seconds from the start of the clip. */
  t: number;
  v: number;
  /** How it gets here from the keyframe before. */
  ease?: EasingName | BezierEasing;
}

export type Keyframes = Partial<Record<KeyframeProperty, Keyframe[]>>;

export interface Transition {
  type: TransitionType;
  dur?: number;
}

export interface TextStyle {
  font?: string;
  size?: number;
  weight?: number;
  color?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  /** In em. */
  letterSpacing?: number;
  uppercase?: boolean;
  bg?: string;
  padding?: number;
  radius?: number;
  shadow?: string;
}

export interface Reveal {
  /** "voice" shows each word when it is spoken. */
  by: "words" | "letters" | "type" | "voice" | "none";
  stagger?: number;
  dur?: number;
}

/** Shows only part of a clip. Its place and size are the clip's maskX, maskY, maskW and maskH. */
export interface Mask {
  shape: "rect" | "ellipse" | "path";
  /** SVG path data, in pixels from the centre of the frame. */
  path?: string;
  /** Width of the soft edge, in pixels. */
  feather?: number;
  /** Hides the inside instead. */
  invert?: boolean;
}

/** Makes a colour see-through, such as a green screen. */
export interface ColorKey {
  /** Such as #00b140. */
  color: string;
  /** From 0, only this exact colour, to 1. */
  tolerance?: number;
  /** How gradually it ends, from 0 to 1. */
  softness?: number;
}

/** Smooth random movement, the same every time. Each number is how far it goes. */
export interface Wiggle {
  x?: number;
  y?: number;
  rotation?: number;
  scale?: number;
  /** Changes of direction a second. */
  speed?: number;
  seed?: number;
}

/** A word in a recording, in seconds of the file. */
export interface SpokenWord {
  t: number;
  end: number;
  word: string;
}

export interface Clip {
  id: string;
  type: ClipType;
  name: string;
  /** Track id. */
  track: string;
  start: number;
  dur: number;
  /** Seconds skipped at the start of the source. */
  in?: number;
  speed?: number;

  /** Scene name, for scene clips. */
  src?: string;
  /** Asset id, for media clips. */
  asset?: string;
  props?: Record<string, PropValue>;
  text?: string;
  style?: TextStyle;
  reveal?: Reveal;
  fill?: string;

  /** Pixels from the centre of the frame. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  scale?: number;
  rotation?: number;
  opacity?: number;
  fit?: "contain" | "cover";
  radius?: number;
  blend?: string;
  filter?: string;
  /** On top of `scale`. */
  scaleX?: number;
  scaleY?: number;
  /** Degrees the clip leans back or to the side, in perspective. */
  tiltX?: number;
  tiltY?: number;
  /** Degrees. */
  skew?: number;
  /** The point it scales and turns around, in pixels from the centre of the frame. */
  anchorX?: number;
  anchorY?: number;
  /** Pixels. */
  blur?: number;
  /** 1 leaves these three as they are. */
  brightness?: number;
  contrast?: number;
  saturation?: number;
  /** Degrees. */
  hue?: number;
  /** Size of the light around bright parts, in pixels. */
  glow?: number;
  /** From 0 to 1. */
  grain?: number;
  /** Pixels that red and blue are apart. */
  split?: number;
  /** Pixels that the picture is bent by. */
  warp?: number;
  key?: ColorKey;
  mask?: Mask;
  maskX?: number;
  maskY?: number;
  maskW?: number;
  maskH?: number;
  /** The id of a group that this clip is drawn in. */
  group?: string;
  /** The id of a clip whose movement this one follows. */
  parent?: string;
  wiggle?: Wiggle;
  /** What keyframes do after the last one. */
  loop?: "cycle" | "pingpong";
  /** Shapes: the effects change everything behind the clip instead of the clip. */
  adjust?: boolean;
  /** The second of the source to show, in place of playing it. In a group, of all that is in it. */
  time?: number;
  keyframes?: Keyframes;
  enter?: Transition;
  exit?: Transition;

  volume?: number;
  muted?: boolean;
  /** Audio: Hz above and below which it gets quieter. */
  lowpass?: number;
  highpass?: number;
  fadeIn?: number;
  fadeOut?: number;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  muted?: boolean;
  hidden?: boolean;
  locked?: boolean;
}

/** A named moment inside a film page. */
export interface FilmMark {
  t: number;
  label: string;
}

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  /** File name inside the project's media folder. Films are linked instead of copied. */
  file?: string;
  dur?: number;
  w?: number;
  h?: number;
  fps?: number;
  hasAudio?: boolean;
  /** Font family. */
  family?: string;
  /** What is said in it. */
  words?: SpokenWord[];
  /** The Web Audio code a sound was made with. */
  code?: string;

  /** Films: the folder the page's links stay inside, and the page relative to it. */
  root?: string;
  page?: string;
  frames?: number;
  marks?: FilmMark[];
}

export interface Marker {
  t: number;
  label: string;
}

export interface Note {
  id: string;
  t: number;
  text: string;
  clip: string | null;
  by: string;
  done: boolean;
  reply?: string;
}

/** What project.json holds. */
export interface ProjectData {
  name: string;
  width: number;
  height: number;
  fps: number;
  background: string;
  duration: number;
  /** Top to bottom: the first visual track is in front. */
  tracks: Track[];
  clips: Clip[];
  assets: Asset[];
  notes: Note[];
  markers: Marker[];
}

export type PropType = "text" | "color" | "number" | "select";

/** Something in a scene that a person can change without touching its code. */
export interface PropDefinition {
  type: PropType;
  value: PropValue;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export type PropDefinitions = Record<string, PropDefinition>;

export interface SceneSummary {
  /** Changes whenever the source changes. */
  hash: string;
  props: PropDefinitions;
  /** It uses the timeline's cues or spoken words. */
  usesMoments?: boolean;
  problem?: string;
}

/** A project as the editor and the exporter see it: scenes are summarised, not sent whole. */
export interface ProjectView extends ProjectData {
  slug: string;
  rev: number;
  scenes: Record<string, SceneSummary>;
  canUndo: boolean;
  canRedo: boolean;
}

export interface ProjectSummary {
  slug: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  clips: number;
  /** When it last changed, in milliseconds since 1970. */
  changed: number;
}
