import type { Asset, Clip, ProjectView } from "@cutroom/contracts/project";
import type { SceneRuntime } from "@cutroom/contracts/runtime";

/** "edit" keeps up with playback and never blocks. "render" waits until every pixel is right. */
export type PlayerMode = "edit" | "render";

/** What a view needs to know about the player it belongs to. */
export interface ViewContext {
  readonly mode: PlayerMode;
  /** The id of the frozen project an export draws from, or "" for the live one. */
  readonly snapshot: string;
  readonly project: ProjectView;
  readonly playing: boolean;
  readonly fonts: Promise<unknown>;
}

export interface Moment {
  /** Seconds since the clip started on the timeline. */
  clipTime: number;
  /** Seconds into the clip's source, after its trim and speed. */
  sourceTime: number;
}

/** Draws the inside of one clip. Its position, entrances and visibility are the player's job. */
export interface ClipView {
  element: HTMLElement;
  ready: Promise<unknown>;
  /** Returns a promise when the picture needs time to be right. */
  draw(clip: Clip, moment: Moment): unknown;
  /** Called when the clip leaves the screen. */
  stop?(): void;
  /** Why it could not load. */
  error?: string;
  /** Scenes and films are pages of their own. */
  frame?: HTMLIFrameElement;
  sceneRuntime?(): SceneRuntime | undefined;
  /** Text clips: the element that holds the words. */
  textElement?: HTMLElement;
}

export type CreateView = (
  context: ViewContext,
  clip: Clip,
  parent: HTMLElement,
  asset: Asset | undefined,
) => ClipView;

export function requireAsset(clip: Clip, asset: Asset | undefined): Asset {
  if (!asset) throw new Error(`The media for "${clip.name}" is missing`);
  return asset;
}

export const mediaUrl = (project: ProjectView, asset: Asset): string =>
  `/media/${project.slug}/${encodeURIComponent(asset.file ?? "")}`;

/** Resolves when a page has loaded, however it turned out. */
export const whenLoaded = (frame: HTMLIFrameElement): Promise<void> =>
  new Promise((resolve) => {
    frame.addEventListener("load", () => resolve(), { once: true });
  });
