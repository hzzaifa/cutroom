import type { Clip, ClipType } from "@cutroom/contracts/project";
import { editor, thumbnailUrl } from "../editor/state.ts";
import { h } from "../lib/dom.ts";

const TILE_HEIGHT = 28;
const MIN_TILE_WIDTH = 20;
const MAX_TILES = 60;
const MAX_PICTURES = 7;
/** New clips get their pictures soon. Changing ones wait for a pause, in milliseconds. */
const FIRST_DELAY = 80;
const CHANGE_DELAY = 700;

const MOVING_TYPES = new Set<ClipType>(["scene", "film", "video"]);

interface Strip {
  signature?: string;
  timer?: number;
}

const strips = new WeakMap<HTMLElement, Strip>();

/** Fills a clip with small pictures of itself, when they are out of date. */
export function updateFilmstrip(element: HTMLElement, clip: Clip, width: number): void {
  const { project } = editor;
  const tileWidth = Math.max(MIN_TILE_WIDTH, (TILE_HEIGHT * project.width) / project.height);
  const tiles = Math.min(MAX_TILES, Math.ceil(width / tileWidth));
  const signature = describeLook(clip, tiles);
  const strip = strips.get(element) ?? {};
  strips.set(element, strip);
  if (strip.signature === signature) return;
  clearTimeout(strip.timer);
  const draw = () => {
    strip.signature = signature;
    element.replaceChildren(...createTiles(clip, tiles, tileWidth));
  };
  strip.timer = window.setTimeout(draw, strip.signature ? CHANGE_DELAY : FIRST_DELAY);
}

/** Changes when the pictures do. */
function describeLook(clip: Clip, tiles: number): string {
  const { id, in: skipped, dur, speed, src, props, text, style, fill, asset } = clip;
  const { x, y, scale, w, h: height, fit, filter } = clip;
  const { scenes, background } = editor.project;
  return JSON.stringify([
    ...[id, tiles, skipped, dur, speed, scenes[src ?? ""]?.hash, background],
    ...[props, text, style, fill, asset, x, y, scale, w, height, fit, filter],
  ]);
}

function createTiles(clip: Clip, count: number, width: number): HTMLElement[] {
  const { in: skipped = 0, dur, speed = 1 } = clip;
  const pictures = Math.min(count, MAX_PICTURES);
  /* The browser would otherwise show the old picture at the same address. */
  const version = Math.random().toString(36).slice(2, 7);
  return Array.from({ length: count }, (_, index) => {
    const picture = Math.floor((index * pictures) / count);
    const progress = MOVING_TYPES.has(clip.type) ? (picture + 0.6) / pictures : 0.5;
    const time = skipped + progress * dur * speed;
    const url = thumbnailUrl(editor.project.slug, clip, time, { version });
    const tile = h("b", { style: `width:${width}px` });
    const image = new Image();
    image.addEventListener("load", () => {
      tile.style.backgroundImage = `url("${url}")`;
    });
    image.src = url;
    return tile;
  });
}
