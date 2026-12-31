import { momentsOf } from "@cutroom/contracts/moments";
import type { Clip, Reveal, SpokenWord, TextStyle } from "@cutroom/contracts/project";
import { createElement } from "../dom.ts";
import { easings } from "../easing.ts";
import { clamp } from "../math.ts";
import type { CreateView } from "./view.ts";

const DEFAULT_WIDTH = 0.84;
const REVEAL_SECONDS = 0.45;
/** Spoken words have to be there when they are heard. */
const VOICE_SECONDS = 0.12;

function textCss(style: TextStyle): string {
  const rules = [
    `font-family:"${style.font || "Inter"}",Inter,-apple-system,"Helvetica Neue",Arial,sans-serif`,
    `font-size:${style.size || 96}px`,
    `font-weight:${style.weight || 700}`,
    `color:${style.color || "#ffffff"}`,
    `text-align:${style.align || "center"}`,
    `line-height:${style.lineHeight || 1.08}`,
    `letter-spacing:${style.letterSpacing ?? -0.02}em`,
    "white-space:pre-wrap",
    "text-wrap:balance",
    "overflow-wrap:break-word",
  ];
  if (style.shadow) rules.push(`text-shadow:${style.shadow}`);
  if (style.uppercase) rules.push("text-transform:uppercase");
  return rules.join(";");
}

function backgroundCss(style: TextStyle): string {
  const padding = style.padding ?? 12;
  return [
    `background:${style.bg}`,
    `padding:${padding}px ${padding * 1.6}px`,
    `border-radius:${style.radius ?? 0}px`,
    "-webkit-box-decoration-break:clone",
    "box-decoration-break:clone",
  ].join(";");
}

/** Fills the host with the words, split into the pieces that appear one after another. */
function splitText(host: HTMLElement, text: string, by: Reveal["by"] | undefined): HTMLElement[] {
  if (!by || by === "none") {
    host.textContent = text;
    return [];
  }
  const addPiece = (parent: HTMLElement, content: string, css = "") => {
    const piece = createElement("span", css, parent);
    piece.textContent = content;
    return piece;
  };
  if (by === "type") return [...text].map((letter) => addPiece(host, letter));

  const pieces: HTMLElement[] = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s/.test(part)) {
      host.append(part);
      continue;
    }
    /* Letters stay together in their word, so a line never breaks inside one. */
    const word = createElement("span", "display:inline-block;white-space:nowrap", host);
    for (const content of by === "letters" ? part : [part]) {
      pieces.push(addPiece(word, content, "display:inline-block"));
    }
  }
  return pieces;
}

/** When each piece of the text is spoken. A word that isn't heard comes with the one before it. */
function spokenTimes(pieces: HTMLElement[], words: SpokenWord[]): number[] {
  const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let next = 0;
  let last = 0;
  return pieces.map((piece) => {
    const wanted = plain(piece.textContent ?? "");
    const found = words.findIndex(({ word }, index) => index >= next && plain(word) === wanted);
    if (wanted && found >= 0) {
      next = found + 1;
      last = words[found]?.t ?? last;
    }
    return last;
  });
}

function drawReveal(
  pieces: HTMLElement[],
  reveal: Reveal,
  clipTime: number,
  spoken: number[],
): void {
  const stagger = reveal.stagger ?? (reveal.by === "words" ? 0.08 : 0.035);
  pieces.forEach((piece, index) => {
    const time = clipTime - (spoken[index] ?? index * stagger);
    if (reveal.by === "type") {
      piece.style.opacity = time >= 0 ? "1" : "0";
      return;
    }
    const shown = easings.out(
      clamp(time / (reveal.dur || (reveal.by === "voice" ? VOICE_SECONDS : REVEAL_SECONDS))),
    );
    piece.style.opacity = String(shown);
    piece.style.transform = shown < 1 ? `translateY(${(1 - shown) * 0.5}em)` : "";
  });
}

export const createTextView: CreateView = (context, _clip, parent) => {
  const element = createElement("div", "position:relative;overflow:visible", parent);
  const textElement = createElement("div", "", element);
  let drawn: string | undefined;
  let pieces: HTMLElement[] = [];
  let spoken: number[] = [];

  const layOut = (clip: Clip) => {
    const width = clip.w || Math.round(context.project.width * DEFAULT_WIDTH);
    const isVoice = clip.reveal?.by === "voice";
    const words = isVoice ? momentsOf(context.project, clip).words : [];
    const signature = JSON.stringify([clip.text, clip.style, clip.reveal, width, words]);
    if (signature === drawn) return;
    drawn = signature;
    const style = clip.style ?? {};
    element.style.width = `${width}px`;
    textElement.style.cssText = textCss(style);
    textElement.textContent = "";
    const host = style.bg ? createElement("span", backgroundCss(style), textElement) : textElement;
    pieces = splitText(host, clip.text ?? "", clip.reveal?.by);
    spoken = isVoice ? spokenTimes(pieces, words) : [];
  };

  return {
    element,
    textElement,
    ready: context.fonts,
    draw(clip, { clipTime }) {
      layOut(clip);
      if (clip.reveal) drawReveal(pieces, clip.reveal, clipTime, spoken);
    },
  };
};
