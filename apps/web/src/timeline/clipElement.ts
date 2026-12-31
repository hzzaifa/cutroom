import type { Clip, Track } from "@cutroom/contracts/project";
import { seek } from "../editor/playback.ts";
import { beginDrag, change, endDrag } from "../editor/project.ts";
import { selectClips, selectInScene } from "../editor/selection.ts";
import { clipEnd, editor, findAsset, findClip, hasSound } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import { editInPlace } from "../lib/editInPlace.ts";
import { openClipMenu } from "../menus/clipMenu.ts";
import { SETTLED } from "../inspector/layerList.ts";
import { startClipDrag } from "./clipDrags.ts";
import { updateFilmstrip } from "./filmstrip.ts";
import { requireClip, snapTime, timeAtPointer, toPixels } from "./scale.ts";
import { createWaveform } from "./waveform.ts";

const AUDIO_WAVE_HEIGHT = 24;
const VIDEO_WAVE_HEIGHT = 12;
/** Film marks closer than this don't both get a label, in pixels. */
const MARK_LABEL_SPACE = 46;
const PULSE_TIME = 1700;

interface ClipParts {
  root: HTMLElement;
  strip: HTMLElement;
  name: HTMLElement;
  details: HTMLElement;
}

/** Elements are kept between redraws, so that a drag never loses the one it holds. */
const parts = new Map<string, ClipParts>();

export const clipElement = (id: string): HTMLElement | undefined => parts.get(id)?.root;

export const clipElements = (): [id: string, element: HTMLElement][] =>
  [...parts].map(([id, { root }]) => [id, root]);

export function forgetDeletedClips(): void {
  for (const id of parts.keys()) if (!findClip(id)) parts.delete(id);
}

export function drawClip(clip: Clip, track: Track): HTMLElement {
  const existing = parts.get(clip.id) ?? createClipElement(clip.id);
  parts.set(clip.id, existing);
  const { root, strip, name, details } = existing;
  const width = toPixels(clip.dur);
  root.style.setProperty("--hue", `var(--${clip.type})`);
  placeClipElement(root, clip);
  name.textContent = describeClip(clip);
  details.replaceChildren(...filmMarks(clip, width), ...keyframeMarks(clip));
  if (hasSound(clip)) {
    const height = track.kind === "audio" ? AUDIO_WAVE_HEIGHT : VIDEO_WAVE_HEIGHT;
    details.append(createWaveform(clip, width, height));
  }
  if (clip.type !== "audio") updateFilmstrip(strip, clip, width);
  return root;
}

export function placeClipElement(
  element: HTMLElement,
  { start, dur }: Pick<Clip, "start" | "dur">,
): void {
  element.style.left = `${toPixels(start)}px`;
  element.style.width = `${Math.max(2, toPixels(dur) - 1)}px`;
}

/** Points out clips that an agent changed. */
export function pulseClips(ids: string[]): void {
  for (const id of ids) {
    const element = clipElement(id);
    if (!element) continue;
    element.classList.remove("pulse");
    /* Reading the layout starts the animation over. */
    void element.offsetWidth;
    element.classList.add("pulse");
    setTimeout(() => element.classList.remove("pulse"), PULSE_TIME);
  }
}

function createClipElement(id: string): ClipParts {
  const strip = h("div", { class: "strip" });
  const name = h("div", { class: "name" });
  const details = h("div");
  const root = h(
    "div",
    {
      class: "clip",
      onpointerdown: (event) => startClipDrag(event, id),
      ondblclick: () => toggleScene(requireClip(id)),
      oncontextmenu: (event) => openMenu(event, requireClip(id)),
    },
    strip,
    name,
    details,
    h("div", { class: "edge start" }),
    h("div", { class: "edge end" }),
  );
  return { root, strip, name, details };
}

function openMenu(event: MouseEvent, clip: Clip): void {
  const openLabel = editor.openScene === clip.id ? "Close scene" : "Open scene";
  openClipMenu(event, clip, {
    time: snapTime(timeAtPointer(event), [clip.id]).time,
    first: [
      clip.type === "scene" && [openLabel, () => toggleScene(clip)],
      ["Rename", () => renameClip(clip)],
    ],
  });
}

function renameClip({ id, name }: Clip): void {
  const words = parts.get(id)?.name;
  if (!words) return;
  /* An agent's change would draw over the field. */
  beginDrag();
  editInPlace(words, {
    value: name,
    save: (typed) => change({ op: "updateClip", id, patch: { name: typed } }, { label: "Rename" }),
    done: endDrag,
  });
}

/** Shows or hides the lanes with the animations inside a scene. */
function toggleScene(clip: Clip): void {
  if (clip.type !== "scene") return;
  const isVisible = editor.time >= clip.start && editor.time < clipEnd(clip);
  if (!isVisible) seek(clip.start + clip.dur * SETTLED);
  if (editor.openScene === clip.id) selectClips([clip.id]);
  else selectInScene(clip.id);
}

function describeClip({ name, speed, muted }: Clip): string {
  const details = [speed && speed !== 1 ? `${speed}×` : "", muted ? "muted" : ""];
  return [name, ...details].filter(Boolean).join("  ");
}

function filmMarks(clip: Clip, width: number): HTMLElement[] {
  if (clip.type !== "film") return [];
  let lastLabel = -Infinity;
  return (findAsset(clip.asset)?.marks ?? []).flatMap(({ t, label }) => {
    const x = toPixels((t - (clip.in || 0)) / (clip.speed || 1));
    if (x <= 1 || x >= width - 4) return [];
    const hasRoom = x - lastLabel > MARK_LABEL_SPACE;
    if (hasRoom) lastLabel = x;
    return [h("div", { class: "film-mark", style: `left:${x}px` }, hasRoom && label)];
  });
}

function keyframeMarks({ keyframes = {} }: Clip): HTMLElement[] {
  const times = new Set(
    Object.values(keyframes)
      .flat()
      .map(({ t }) => t),
  );
  return [...times].map((time) =>
    h("div", { class: "keyframe-mark", style: `left:${toPixels(time)}px` }),
  );
}
