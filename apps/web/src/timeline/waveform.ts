import type { Clip } from "@cutroom/contracts/project";
import { editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";

/** The server sends this many peaks for each second. */
const PEAKS_PER_SECOND = 50;
const MAX_WIDTH = 6000;
const MAX_VOLUME = 1.5;
/** Of the colour that the clip writes in. */
const OPACITY = 0.55;

const loadedPeaks = new Map<string, Promise<Uint8Array>>();

function loadPeaks(asset: string): Promise<Uint8Array> {
  let peaks = loadedPeaks.get(asset);
  if (!peaks) {
    peaks = fetch(`/peaks/${editor.project.slug}/${asset}`)
      .then((response) => (response.ok ? response.arrayBuffer() : new ArrayBuffer()))
      .then((buffer) => new Uint8Array(buffer));
    loadedPeaks.set(asset, peaks);
  }
  return peaks;
}

/** A clip's sound as bars, with its volume and fades. It is drawn once the peaks are here. */
export function createWaveform(clip: Clip, width: number, height: number): HTMLCanvasElement {
  const canvas = h("canvas", { style: `width:${width}px;height:${height}px` });
  canvas.width = Math.min(MAX_WIDTH, Math.max(1, Math.round(width)));
  canvas.height = height * 2;
  loadPeaks(clip.asset ?? "")
    .then((peaks) => drawWaveform(canvas, clip, peaks))
    .catch(() => {});
  return canvas;
}

function drawWaveform(canvas: HTMLCanvasElement, clip: Clip, peaks: Uint8Array): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = getComputedStyle(canvas).color;
  context.globalAlpha = OPACITY;
  const { width, height } = canvas;
  const { dur, speed = 1, in: skipped = 0, volume = 1, fadeIn, fadeOut } = clip;
  const firstPeak = skipped * PEAKS_PER_SECOND;
  const peaksPerPixel = (dur * speed * PEAKS_PER_SECOND) / width;
  for (let x = 0; x < width; x++) {
    const from = Math.floor(firstPeak + x * peaksPerPixel);
    const to = Math.max(from + 1, Math.floor(firstPeak + (x + 1) * peaksPerPixel));
    const loudest = Math.max(0, ...peaks.subarray(from, to)) / 255;
    const time = (x / width) * dur;
    const fade = Math.min(1, fadeIn ? time / fadeIn : 1, fadeOut ? (dur - time) / fadeOut : 1);
    const level = Math.min(1, loudest * Math.min(MAX_VOLUME, volume) * fade);
    const bar = Math.max(1, level * height);
    context.fillRect(x, height - bar, 1, bar);
  }
}
