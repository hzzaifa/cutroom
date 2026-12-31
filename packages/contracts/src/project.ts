/** The shape of a project, as saved in project.json and as sent to the editor. Times are in seconds. */

export const VISUAL_CLIP_TYPES = ["scene", "text", "image", "video", "film", "shape"] as const;
export const CLIP_TYPES = [...VISUAL_CLIP_TYPES, "audio"] as const;
export type ClipType = (typeof CLIP_TYPES)[number];

export const KEYFRAME_PROPERTIES = ["x", "y", "scale", "rotation", "opacity"] as const;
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

export type EasingName = "linear" | "in" | "out" | "inOut" | "back" | "hold";
export type TrackKind = "visual" | "audio";
export type AssetKind = "video" | "audio" | "image" | "font" | "film";
export type PropValue = string | number;

export interface Keyframe {
  /** Seconds from the start of the clip. */
  t: number;
  v: number;
  ease?: EasingName;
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
  by: "words" | "letters" | "type" | "none";
  stagger?: number;
  dur?: number;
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
  keyframes?: Keyframes;
  enter?: Transition;
  exit?: Transition;

  volume?: number;
  muted?: boolean;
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
