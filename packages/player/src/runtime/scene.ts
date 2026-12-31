/**
 * Runs inside every scene, before its own code. It replaces the clock: time only moves when the
 * editor or the exporter says so. That makes any CSS animation, canvas or animation loop
 * scrubbable, and gives the same frame in the preview and in the export.
 */
import type { BezierEasing, PropValue, SpokenWord } from "@cutroom/contracts/project";
import { bezier, easings, type Easing } from "../easing.ts";
import { clamp } from "../math.ts";
import { createRandom, randomAt } from "../random.ts";
import { installClock } from "./clock.ts";
import { describeDrawnLayers } from "./drawnLayers.ts";
import { seekExternalPlayer, seekPageAnimations, type ExternalPlayer } from "./pageAnimations.ts";
import type {} from "./globals.ts";

interface FrameInfo {
  t: number;
  frame: number;
  dur: number;
  /** 0 to 1 through the clip. */
  p: number;
  props: Record<string, PropValue>;
  width: number;
  height: number;
}

type FrameCallback = (info: FrameInfo) => unknown;

const MAX_ERRORS = 20;

const config = window.__cutroomConfig;
const frameCallbacks: FrameCallback[] = [];
const waits: unknown[] = [];
const externalPlayers: ExternalPlayer[] = [];
const errors: string[] = [];

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function report(message: string): void {
  if (errors.length < MAX_ERRORS && !errors.includes(message)) errors.push(message);
}

function attempt(label: string, action: () => void): void {
  try {
    action();
  } catch (error) {
    report(label + messageOf(error));
  }
}

window.addEventListener(
  "error",
  (event) => {
    const { target } = event;
    if (target instanceof Element) {
      const address = target.getAttribute("src") ?? target.getAttribute("href") ?? "";
      report(`could not load ${new URL(address, document.baseURI)}`);
    } else report(`${event.message} (line ${event.lineno})`);
  },
  true,
);
window.addEventListener("unhandledrejection", (event) => report(messageOf(event.reason)));

Math.random = createRandom(1);
const clock = installClock((error) => report(`requestAnimationFrame: ${messageOf(error)}`));

const plainWord = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function findPhrase(words: SpokenWord[], phrase: string, nth: number): number | undefined {
  const wanted = phrase.split(/\s+/).map(plainWord).filter(Boolean);
  const matches = words.filter((_, index) =>
    wanted.every((word, offset) => plainWord(words[index + offset]?.word ?? "") === word),
  );
  return wanted.length ? matches[nth - 1]?.t : undefined;
}

/** What a scene's own scripts use. Documented for agents in the "scenes" guide. */
const scene = {
  width: config.width,
  height: config.height,
  fps: config.fps,
  dur: config.dur,
  props: config.props,
  t: 0,
  frame: 0,

  onFrame(callback: FrameCallback): void {
    frameCallbacks.push(callback);
  },
  /** Holds the first frame until a promise settles. */
  waitFor<T>(promise: T): T {
    waits.push(promise);
    return promise;
  },
  /** Takes over anything with its own clock: a GSAP timeline, a Lottie player, a Web Animation. */
  use<T extends ExternalPlayer>(player: T): T {
    player.pause?.();
    externalPlayers.push(player);
    return player;
  },
  /** A 2D context the size of the frame, cleared before each frame. */
  canvas(): CanvasRenderingContext2D {
    const canvas = document.createElement("canvas");
    canvas.width = config.width;
    canvas.height = config.height;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    document.body.append(canvas);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2D canvas");
    frameCallbacks.push(() => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    });
    return context;
  },
  /** When a timeline marker comes, in seconds of the scene. */
  cue(name: string, fallback?: number): number {
    const time = config.moments.cues[name] ?? fallback;
    if (time !== undefined) return time;
    const names = Object.keys(config.moments.cues).join(", ") || "none";
    throw new Error(`no marker called "${name}" on the timeline. There are: ${names}`);
  },
  /** What is said while the scene plays: { t, end, word }, in seconds of the scene. */
  words: config.moments.words,
  /** When a word or a few words in a row are said. `nth` picks a later time. */
  said(phrase: string, nth = 1): number {
    const time = findPhrase(config.moments.words, phrase, nth);
    if (time !== undefined) return time;
    throw new Error(`"${phrase}" isn't said while this scene plays`);
  },
  random: randomAt,
  clamp,
  ease: easings,
  bezier: (...points: BezierEasing): Easing => bezier(points),
  lerp: (from: number, to: number, x: number): number => from + (to - from) * x,
  /** 0 to 1 between two times, eased. */
  prog(from: number, to: number, ease: string | Easing = "out"): number {
    const apply =
      typeof ease === "function"
        ? ease
        : ((easings as Record<string, Easing>)[ease] ?? easings.out);
    return apply(clamp((scene.t - from) / Math.max(1e-6, to - from)));
  },
};
Object.assign(window, { scene });

function seek(time: number): Promise<unknown> | null {
  clock.set(time);
  scene.t = time;
  scene.frame = Math.round(time * config.fps);
  const pending: unknown[] = [];

  const info: FrameInfo = {
    t: time,
    frame: scene.frame,
    dur: scene.dur,
    p: clamp(time / scene.dur),
    props: config.props,
    width: config.width,
    height: config.height,
  };
  for (const callback of frameCallbacks) {
    attempt("onFrame: ", () => {
      const result = callback(info);
      if (result instanceof Promise) pending.push(result);
    });
  }
  clock.runAnimationFrames();
  for (const player of externalPlayers) attempt("", () => seekExternalPlayer(player, time));
  pending.push(...seekPageAnimations(time));

  if (!pending.length) return null;
  return Promise.all(pending).catch((error) => report(messageOf(error)));
}

async function prepare(): Promise<void> {
  if (document.readyState !== "complete") {
    await new Promise((resolve) => {
      window.addEventListener("load", resolve, { once: true });
    });
  }
  await Promise.all(
    [...document.fonts].map((font) =>
      font.load().catch(() => report(`could not load font ${font.family}`)),
    ),
  );
  await Promise.all(
    waits.map((wait) => Promise.resolve(wait).catch((error) => report(messageOf(error)))),
  );
  await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
  await seek(0);
}

window.__cutroomScene = {
  ready: prepare(),
  errors,
  seek,
  configure(changes) {
    Object.assign(config, changes);
    scene.dur = config.dur;
  },
  layers: describeDrawnLayers,
};
