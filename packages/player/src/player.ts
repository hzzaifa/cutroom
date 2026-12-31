import { momentsOf } from "@cutroom/contracts/moments";
import type { Asset, Clip, ProjectView } from "@cutroom/contracts/project";
import type { SceneRuntime } from "@cutroom/contracts/runtime";
import { ClipNode } from "./clipNode.ts";
import { createElement } from "./dom.ts";
import { groupsOf, timeInside } from "./groups.ts";
import { mediaUrl, type ClipView, type PlayerMode, type ViewContext } from "./views/view.ts";

export type { ClipView } from "./views/view.ts";

/** Clips that start this soon are loaded ahead of time while editing, in seconds. */
const PRELOAD_SECONDS = 3;
/** Clips this far from the playhead are dropped to free memory, in seconds. */
const KEEP_SECONDS = 10;

interface PlacedClip {
  clip: Clip;
  /** Higher is in front. */
  layer: number;
  hidden: boolean;
}

export interface PlayerOptions {
  mode?: PlayerMode;
  snapshot?: string;
}

/** Draws a project at any moment. The editor and the exporter both use this class. */
export class Player implements ViewContext {
  readonly mode: PlayerMode;
  readonly snapshot: string;
  fonts: Promise<unknown> = Promise.resolve();
  time = 0;
  playing = false;
  /** Draw only these clips. */
  only: string[] | null = null;

  private readonly root: HTMLElement;
  private readonly fontStyle: HTMLStyleElement;
  private readonly nodes = new Map<string, ClipNode>();
  private assets = new Map<string, Asset>();
  private placed: PlacedClip[] = [];
  private loaded: ProjectView | undefined;
  private fontCss = "";

  constructor(root: HTMLElement, { mode = "edit", snapshot = "" }: PlayerOptions = {}) {
    this.root = root;
    this.mode = mode;
    this.snapshot = snapshot;
    root.style.position = "relative";
    root.style.overflow = "hidden";
    this.fontStyle = createElement("style", "", document.head);
  }

  get project(): ProjectView {
    if (!this.loaded) throw new Error("The player has no project yet");
    return this.loaded;
  }

  load(project: ProjectView): void {
    this.loaded = project;
    this.assets = new Map(project.assets.map((asset) => [asset.id, asset]));
    this.root.style.width = `${project.width}px`;
    this.root.style.height = `${project.height}px`;
    this.root.style.background = project.background;
    this.loadFonts(project);
    this.placed = placeClips(project);
    const ids = new Set(project.clips.map(({ id }) => id));
    for (const id of this.nodes.keys()) if (!ids.has(id)) this.discard(id);
  }

  /** Clips on screen at a moment, front to back. */
  clipsAt(time: number): Clip[] {
    /* Less than half a frame of slack, so rounding never drops or doubles a frame at a cut. */
    const slack = 0.4 / this.project.fps;
    return this.placed
      .filter(({ clip, hidden }) => {
        const isAt = ({ start, dur }: Clip, moment: number) =>
          moment >= start - slack && moment < start + dur - slack;
        if (hidden || !this.isWanted(clip)) return false;
        let inside = time;
        for (const group of groupsOf(this.project, clip).toReversed()) {
          const isHidden = this.placed.some((other) => other.clip === group && other.hidden);
          if (isHidden || !isAt(group, inside)) return false;
          inside = timeInside(group, inside);
        }
        return isAt(clip, inside);
      })
      .toSorted((a, b) => b.layer - a.layer)
      .map(({ clip }) => clip);
  }

  /** Shows a moment. In "render" mode it resolves when the picture is complete. */
  async seek(time: number): Promise<void> {
    this.time = time;
    const onScreen = new Set(this.clipsAt(time));
    const drawings: Promise<unknown>[] = [];

    for (const { clip, layer } of this.placed) {
      if (!onScreen.has(clip)) {
        this.keepOrDrop(clip, time);
        continue;
      }
      const node = this.prepare(clip);
      const groups = groupsOf(this.project, clip).toReversed();
      const inside = groups.reduce((moment, group) => timeInside(group, moment), time);
      const clipTime = Math.max(0, inside - clip.start);
      if (this.mode === "render") {
        drawings.push(
          node.ready.then(() => {
            if (node.view?.error) throw new Error(`${clip.name}: ${node.view.error}`);
            return node.draw(clip, clipTime, layer);
          }),
        );
      } else if (node.view) void node.draw(clip, clipTime, layer);
    }
    if (this.mode === "render") await Promise.all([this.fonts, ...drawings]);
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    if (!playing) void this.seek(this.time);
  }

  view(clipId: string): ClipView | undefined {
    return this.nodes.get(clipId)?.view;
  }

  views(): [clipId: string, view: ClipView | undefined][] {
    return [...this.nodes].map(([id, node]) => [id, node.view]);
  }

  wrapper(clipId: string): HTMLElement | undefined {
    return this.nodes.get(clipId)?.wrapper;
  }

  sceneRuntime(clipId: string): SceneRuntime | undefined {
    return this.view(clipId)?.sceneRuntime?.();
  }

  /** Forgets how a clip is drawn, so that the next seek builds it again. */
  discard(clipId: string): void {
    this.nodes.get(clipId)?.remove();
    this.nodes.delete(clipId);
  }

  /** With `only`, a group is drawn for what is in it, and everything in it is drawn with it. */
  private isWanted(clip: Clip): boolean {
    const { only, project } = this;
    if (!only) return true;
    const isListed = (candidate: Clip) =>
      [candidate, ...groupsOf(project, candidate)].some(({ id }) => only.includes(id));
    return (
      isListed(clip) ||
      (clip.type === "group" &&
        project.clips.some((other) => isListed(other) && groupsOf(project, other).includes(clip)))
    );
  }

  private keepOrDrop(clip: Clip, time: number): void {
    const node = this.nodes.get(clip.id);
    node?.hide();
    const isFar = time < clip.start - KEEP_SECONDS || time > clip.start + clip.dur + KEEP_SECONDS;
    if (node && isFar) this.discard(clip.id);
    const isNext = clip.start > time && clip.start < time + PRELOAD_SECONDS;
    if (this.mode === "edit" && !this.only && isNext) this.prepare(clip);
  }

  private prepare(clip: Clip): ClipNode {
    const [group] = groupsOf(this.project, clip);
    const parent = group ? this.prepare(group).wrapper : this.root;
    let node = this.nodes.get(clip.id);
    if (node?.wrapper.parentElement !== parent) {
      this.discard(clip.id);
      node = undefined;
    }
    if (!node) {
      node = new ClipNode(this, clip, parent);
      this.nodes.set(clip.id, node);
    }
    const asset = clip.asset ? this.assets.get(clip.asset) : undefined;
    const isNew = node.update(clip, asset, this.signature(clip));
    if (isNew && this.mode === "edit") void node.ready.then(() => this.seek(this.time));
    return node;
  }

  /** Changes when the clip has to be loaded again, and not when it only moves. */
  private signature(clip: Clip): string {
    const { width, height, fps, scenes } = this.project;
    const { hash, usesMoments } = scenes[clip.src ?? ""] ?? {};
    const scene = clip.type === "scene" ? [hash, width, height, fps] : undefined;
    const moments = usesMoments ? momentsOf(this.project, clip) : undefined;
    return JSON.stringify([
      ...[clip.type, clip.asset, clip.src, clip.props, clip.adjust],
      ...[scene, moments, this.fontCss],
    ]);
  }

  private loadFonts(project: ProjectView): void {
    const css = project.assets
      .filter((asset) => asset.kind === "font")
      .map(
        (asset) =>
          `@font-face{font-family:"${asset.family}";src:url("${mediaUrl(project, asset)}");font-weight:100 900;font-display:block}`,
      )
      .join("");
    if (css === this.fontCss) return;
    this.fontCss = css;
    this.fontStyle.textContent = css;
    this.fonts = Promise.all([...document.fonts].map((font) => font.load().catch(() => {})));
  }
}

function placeClips(project: ProjectView): PlacedClip[] {
  const tracks = project.tracks.filter((track) => track.kind === "visual");
  return project.clips
    .filter((clip) => clip.type !== "audio")
    .map((clip) => {
      const index = tracks.findIndex((track) => track.id === clip.track);
      return { clip, layer: tracks.length - index, hidden: Boolean(tracks[index]?.hidden) };
    });
}
