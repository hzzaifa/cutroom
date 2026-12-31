import { formatProjectTime, frameLength, isLoaded } from "../editor/state.ts";
import { query } from "../lib/dom.ts";
import { scrollElement, toPixels, toSeconds, visibleWidth } from "./scale.ts";

const HEIGHT = 32;
/** Labels need this much room, in pixels. */
const LABEL_SPACE = 64;
/** Clear of the playhead's handle when it is at the same time. */
const LABEL_OFFSET = 8;
/** The labels stand above the short ticks, and below the markers. */
const LABEL_BASELINE = 24;
const LABEL_TICK_TOP = 16;
const SHORT_TICK_TOP = 28;
/** Ticks are fainter than the labels. */
const TICK_OPACITY = 0.4;

interface TickSteps {
  /** Seconds between labels. */
  label: number;
  /** Seconds between ticks. */
  tick: number;
}

function chooseSteps(): TickSteps {
  const frame = frameLength();
  const steps = [frame, frame * 5, 0.5, 1, 2, 5, 10, 30, 60];
  const label = steps.find((step) => toPixels(step) >= LABEL_SPACE) ?? 120;
  if (label <= frame * 5) return { label, tick: frame };
  return { label, tick: label / ([1, 5, 10].includes(label) ? 5 : 4) };
}

/** With frames when zoomed in, otherwise as minutes and seconds. */
function formatLabel(time: number, step: number): string {
  if (step < 0.5) return formatProjectTime(time).slice(2);
  const [seconds = "", tenths] = String(Number((time % 60).toFixed(1))).split(".");
  const clock = `${Math.floor(time / 60)}:${seconds.padStart(2, "0")}`;
  return tenths ? `${clock}.${tenths}` : clock;
}

/** Only draws what is on screen, so that a long video costs no more than a short one. */
export function drawRuler(): void {
  const width = visibleWidth();
  if (!isLoaded() || width < 10) return;
  const canvas = query<HTMLCanvasElement>(".ruler canvas");
  canvas.width = width * devicePixelRatio;
  canvas.height = HEIGHT * devicePixelRatio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${HEIGHT}px`;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(devicePixelRatio, devicePixelRatio);
  context.font = "10px -apple-system, sans-serif";
  const { color } = getComputedStyle(canvas);
  context.fillStyle = color;
  context.strokeStyle = color;

  const { scrollLeft } = scrollElement();
  const { label, tick } = chooseSteps();
  const last = toSeconds(scrollLeft + width) / tick;
  context.beginPath();
  for (let index = Math.floor(toSeconds(scrollLeft) / tick); index < last; index++) {
    const time = index * tick;
    const x = Math.round(toPixels(time) - scrollLeft) + 0.5;
    const hasLabel = Math.abs(time / label - Math.round(time / label)) < 1e-4;
    context.moveTo(x, hasLabel ? LABEL_TICK_TOP : SHORT_TICK_TOP);
    context.lineTo(x, HEIGHT);
    if (hasLabel) context.fillText(formatLabel(time, label), x + LABEL_OFFSET, LABEL_BASELINE);
  }
  context.globalAlpha = TICK_OPACITY;
  context.stroke();
}
