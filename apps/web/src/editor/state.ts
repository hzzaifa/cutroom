import type { Asset, Clip, ProjectView, Track } from "@cutroom/contracts/project";
import { Player } from "@cutroom/player/player";
import { SoundPlayer } from "@cutroom/player/sound";
import { createProjectApi, type ProjectApi } from "../lib/api.ts";
import { query } from "../lib/dom.ts";
import { formatTime } from "../lib/time.ts";

/** A layer inside the scene that was opened with a double click. */
export interface LayerSelection {
  n: number;
  name: string;
}

interface EditorState {
  project: ProjectView;
  api: ProjectApi;
  player: Player;
  sound: SoundPlayer;
  /** The playhead, in seconds. */
  time: number;
  isPlaying: boolean;
  isLooping: boolean;
  /** Snap to edges, marks and the playhead while dragging. */
  isSnapping: boolean;
  /** Ids of the selected clips. */
  selection: Set<string>;
  /** The scene clip whose layers are being edited. */
  openScene: string | null;
  layer: LayerSelection | null;
  pixelsPerSecond: number;
  /** Drags that are running. */
  drags: number;
}

/** The one editor on the page. It is filled in before anything else runs. */
export const editor = {
  time: 0,
  isPlaying: false,
  isLooping: false,
  isSnapping: true,
  selection: new Set<string>(),
  openScene: null,
  layer: null,
  pixelsPerSecond: 90,
  drags: 0,
} as unknown as EditorState;

export function initState(slug: string): void {
  editor.api = createProjectApi(slug);
  editor.player = new Player(query("#root"));
  editor.sound = new SoundPlayer();
}

/** Times closer than this are the same moment, in seconds. */
export const SAME_TIME = 1e-4;

/** False until the server has sent the project. */
export const isLoaded = (): boolean => Boolean(editor.project);

export const findClip = (id: string | null | undefined): Clip | undefined =>
  editor.project.clips.find((clip) => clip.id === id);

export const findAsset = (id: string | undefined): Asset | undefined =>
  editor.project.assets.find((asset) => asset.id === id);

export const findTrack = (id: string | undefined): Track | undefined =>
  editor.project.tracks.find((track) => track.id === id);

export const selectedClips = (): Clip[] =>
  [...editor.selection].flatMap((id) => findClip(id) ?? []);

export const openSceneClip = (): Clip | undefined => findClip(editor.openScene);

export const hasSound = ({ type, asset }: Clip): boolean =>
  type === "audio" || (type === "video" && Boolean(findAsset(asset)?.hasAudio));

export const clipEnd = (clip: Clip): number => clip.start + clip.dur;

export const frameLength = (): number => 1 / editor.project.fps;

export const snapToFrame = (time: number): number =>
  Math.max(0, Math.round(time * editor.project.fps) / editor.project.fps);

export const formatProjectTime = (time: number): string => formatTime(time, editor.project.fps);

export const thumbnailUrl = (
  slug: string,
  clip: Clip,
  time: number,
  options: { version?: string; size?: string } = {},
): string => {
  const search = new URLSearchParams({ t: time.toFixed(1), ...options });
  return `/thumb/${slug}/${clip.id}?${search}`;
};
