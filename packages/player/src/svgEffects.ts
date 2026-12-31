/** Effects that CSS doesn't have, as SVG filters. They are redrawn for each frame from its time. */
import type { Clip } from "@cutroom/contracts/project";
import { valueAt } from "./keyframes.ts";

const NAMESPACE = "http://www.w3.org/2000/svg";
/** How often the pattern of grain and of warping changes, in times a second. */
const GRAIN_RATE = 24;
const WARP_RATE = 1;
const WARP_SIZE = 0.006;
const DEFAULT_TOLERANCE = 0.45;
const DEFAULT_SOFTNESS = 0.2;

interface Size {
  width: number;
  height: number;
}

/** Holds the filters and the clip path of one clip. */
export class SvgEffects {
  private readonly svg: SVGSVGElement;
  private readonly id: string;
  private markup = "";

  constructor(parent: HTMLElement, clipId: string) {
    this.id = clipId;
    this.svg = document.createElementNS(NAMESPACE, "svg");
    this.svg.style.cssText = "position:absolute;width:0;height:0";
    parent.append(this.svg);
  }

  /** The parts of a CSS filter that go before and after the clip's colours and blur. */
  update(clip: Clip, time: number, frame: Size): { before: string; after: string; path: string } {
    const before = [keyFilter(clip), warpFilter(clip, time), splitFilter(clip, time)].join("");
    const after = [glowFilter(clip, time), grainFilter(clip, time)].join("");
    const path = maskPath(clip, time, frame);
    const markup = [
      before && this.filter("before", before),
      after && this.filter("after", after),
      path && `<clipPath id="${this.id}-path" clipPathUnits="userSpaceOnUse">${path}</clipPath>`,
    ]
      .filter(Boolean)
      .join("");
    if (markup !== this.markup) {
      this.markup = markup;
      this.svg.innerHTML = markup;
    }
    const link = (name: string, content: string) => (content ? `url(#${this.id}-${name})` : "");
    return {
      before: link("before", before),
      after: link("after", after),
      path: link("path", path),
    };
  }

  private filter(name: string, content: string): string {
    const region = 'x="-25%" y="-25%" width="150%" height="150%"';
    return `<filter id="${this.id}-${name}" ${region} color-interpolation-filters="sRGB">${START}${content}</filter>`;
  }
}

/** Each effect reads `now` and leaves its picture there. */
const START = '<feOffset in="SourceGraphic" result="now"/>';

const matrix = (rows: number[][]): string =>
  `type="matrix" values="${rows.map((row) => row.join(" ")).join(" ")}"`;

/** Makes one colour see-through. It compares colour without brightness, so shadows go as well. */
function keyFilter({ key }: Clip): string {
  if (!key) return "";
  const { tolerance = DEFAULT_TOLERANCE, softness = DEFAULT_SOFTNESS } = key;
  const rgb = [1, 3, 5].map((at) => parseInt(key.color.slice(at, at + 2), 16) / 255);
  const mean = rgb.reduce((sum, value) => sum + value, 0) / 3;
  const chroma = rgb.map((value) => value - mean);
  const strength = chroma.reduce((sum, value) => sum + value ** 2, 0);
  if (strength < 1e-3) return "";
  const soft = Math.max(0.01, softness);
  const alpha = [...chroma.map((value) => -value / strength / soft), 0, (1 - tolerance) / soft];
  const rows = [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], alpha];
  /* What was empty before stays empty. */
  return (
    `<feColorMatrix in="now" ${matrix(rows)} result="keyed"/>` +
    '<feComposite in="keyed" in2="now" operator="in" result="now"/>'
  );
}

/** Bends the picture like water or heat. Two still patterns fade into each other, over and over. */
function warpFilter(clip: Clip, time: number): string {
  const amount = valueAt(clip, "warp", time);
  if (!amount) return "";
  const position = (clip.start + time) * WARP_RATE;
  const index = Math.floor(position);
  const progress = position - index;
  const noise = (seed: number, name: string) =>
    `<feTurbulence type="fractalNoise" baseFrequency="${WARP_SIZE}" numOctaves="2" seed="${seed % 10_000}" result="${name}"/>`;
  return (
    noise(index, "a") +
    noise(index + 1, "b") +
    `<feComposite in="a" in2="b" operator="arithmetic" k2="${1 - progress}" k3="${progress}" result="noise"/>` +
    `<feDisplacementMap in="now" in2="noise" scale="${amount * 2}" xChannelSelector="R" yChannelSelector="G" result="now"/>`
  );
}

/** Pulls red and blue apart, like a cheap lens or a broken signal. */
function splitFilter(clip: Clip, time: number): string {
  const amount = valueAt(clip, "split", time);
  if (!amount) return "";
  const only = (channel: number, dx: number, name: string) => {
    const rows = [0, 1, 2].map((row) =>
      [0, 1, 2, 3, 4].map((column) => Number(row === channel && column === channel)),
    );
    return (
      `<feOffset in="now" dx="${dx}" result="moved"/>` +
      `<feColorMatrix in="moved" ${matrix([...rows, [0, 0, 0, 1, 0]])} result="${name}"/>`
    );
  };
  return (
    only(0, -amount, "red") +
    only(1, 0, "green") +
    only(2, amount, "blue") +
    '<feBlend in="red" in2="green" mode="screen" result="both"/>' +
    '<feBlend in="both" in2="blue" mode="screen" result="now"/>'
  );
}

/** Light that spills over from the bright parts. */
function glowFilter(clip: Clip, time: number): string {
  const size = valueAt(clip, "glow", time);
  if (size <= 0) return "";
  return (
    `<feGaussianBlur in="now" stdDeviation="${size}" result="light"/>` +
    '<feBlend in="light" in2="now" mode="screen" result="now"/>'
  );
}

/** Film grain, a new pattern for each frame of film. */
function grainFilter(clip: Clip, time: number): string {
  const amount = valueAt(clip, "grain", time);
  if (amount <= 0) return "";
  const seed = Math.floor((clip.start + time) * GRAIN_RATE + 1e-3) % 10_000;
  const gray = [0.6, 0.6, 0.6, 0, -0.4];
  return (
    `<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="${seed}"/>` +
    `<feColorMatrix ${matrix([gray, gray, gray, [0, 0, 0, 0, 1]])} result="noise"/>` +
    `<feComposite in="now" in2="noise" operator="arithmetic" k2="1" k3="${amount}" k4="${-amount / 2}" result="grainy"/>` +
    '<feComposite in="grainy" in2="now" operator="in" result="now"/>'
  );
}

/** A drawn mask. Its points count from the centre of the frame. */
function maskPath(clip: Clip, time: number, { width, height }: Size): string {
  const { mask } = clip;
  if (mask?.shape !== "path" || !mask.path) return "";
  const x = width / 2 + valueAt(clip, "maskX", time);
  const y = height / 2 + valueAt(clip, "maskY", time);
  /* Far larger than any frame: with the even-odd rule the path becomes a hole in it. */
  const around = mask.invert ? "M-30000 -30000H30000V30000H-30000Z " : "";
  const path = mask.path.replace(/[^\w\s.,+-]/g, "");
  return `<path transform="translate(${x} ${y})" clip-rule="evenodd" d="${around}${path}"/>`;
}
