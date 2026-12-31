/** What the pages inside the player expose: scenes, film pages and the exporter's page. */
import type { ClipProblem } from "./events.ts";
import type { Moments } from "./moments.ts";
import type { FilmMark, ProjectView, PropValue } from "./project.ts";

/** Written into every scene before its own code runs. */
export interface SceneConfig {
  width: number;
  height: number;
  fps: number;
  dur: number;
  props: Record<string, PropValue>;
  moments: Moments;
}

export interface LayerAnimation {
  name: string;
  delay: number;
  dur: number;
  /** A number, or "infinite". */
  count: string;
}

/** x, y, width, height in scene pixels. */
export type Rect = [number, number, number, number];

/** An element of a scene as it is drawn right now. */
export interface DrawnLayer {
  /** Position among the scene's elements, in source order. */
  n: number;
  tag: string;
  name: string;
  text?: string;
  rect: Rect;
  anims: LayerAnimation[];
}

export interface SceneRuntime {
  ready: Promise<void>;
  errors: string[];
  seek(t: number): Promise<unknown> | null;
  configure(config: Partial<SceneConfig>): void;
  layers(): DrawnLayer[];
}

export interface FilmInfo {
  width?: number;
  height?: number;
  fps: number;
  frames: number;
  marks: FilmMark[];
}

/** Words in the picture. */
export interface TextOnScreen {
  clip: string;
  text: string;
  /** Height of the letters' font in the project's pixels. */
  size: number;
  /** x, y, width, height in the project's pixels. */
  box: readonly [number, number, number, number];
}

/** The exporter drives its page through this, from outside the browser. */
export interface RendererPage {
  /** `only` limits the picture to some clips; `snapshot` names the frozen project of an export. */
  load(project: ProjectView, only: string[] | null, snapshot: string): Promise<void>;
  /** Resolves when every pixel is right. */
  seek(t: number): Promise<void>;
  problems(): ClipProblem[];
  layers(clip: string): DrawnLayer[];
  texts(): TextOnScreen[];
  filmInfo(clip: string): FilmInfo;
  synthesize(slug: string, code: string, dur: number): Promise<{ wav: string; peak: number }>;
}
