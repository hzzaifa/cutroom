/**
 * Lets the player drive a finished "film" page: any page that answers ?render=0,1,2 by drawing
 * each frame and posting it to /frame/N. The page's own loop runs untouched. We only hand it the
 * frame number we want, and hold its upload until we want another.
 */
import type { FilmInfo } from "@cutroom/contracts/runtime";
import type {} from "./globals.ts";

interface Waiter {
  frame: number;
  resolve(picture: HTMLCanvasElement | null): void;
  reject(error: Error): void;
}

let wantedFrame = 0;
let lastFrame = -1;
let picture: HTMLCanvasElement | null = null;
let failure: Error | undefined;
let waiters: Waiter[] = [];
/** Lets the page's loop go on to its next frame. */
let releaseUpload: (() => void) | undefined;

/** An endless list of frame numbers, each being the frame we want at that moment. */
const endlessFrames = {
  length: 1,
  [Symbol.iterator]: () => ({ next: () => ({ value: wantedFrame, done: false }) }),
};
const originalGet = URLSearchParams.prototype.get;
URLSearchParams.prototype.get = function get(name) {
  if (name !== "render") return originalGet.call(this, name);
  /* Pages read this as `get("render").split(",").map(Number)`. */
  return { split: () => ({ map: () => endlessFrames }) } as unknown as string;
};

function keepPicture(source: HTMLCanvasElement | OffscreenCanvas): void {
  if (!picture || picture.width !== source.width || picture.height !== source.height) {
    picture = document.createElement("canvas");
    picture.width = source.width;
    picture.height = source.height;
  }
  const context = picture.getContext("2d");
  context?.clearRect(0, 0, picture.width, picture.height);
  context?.drawImage(source, 0, 0);
}

/* The page would spend its time compressing a picture that we already have. */
const emptyBlob = () => new Blob(["x"]);
HTMLCanvasElement.prototype.toBlob = function toBlob(callback) {
  keepPicture(this);
  queueMicrotask(() => callback(emptyBlob()));
};
OffscreenCanvas.prototype.convertToBlob = function convertToBlob() {
  keepPicture(this);
  return Promise.resolve(emptyBlob());
};

function fail(message: string): void {
  failure = new Error(message);
  for (const waiter of waiters.splice(0)) waiter.reject(failure);
}

/** The page finished a frame. Answers when it should draw another. */
function receiveFrame(frame: number): Promise<Response> {
  lastFrame = frame;
  const answered = waiters.filter((waiter) => frame === wantedFrame || waiter.frame === frame);
  waiters = waiters.filter((waiter) => !answered.includes(waiter));
  for (const waiter of answered) waiter.resolve(picture);
  if (frame !== wantedFrame) return Promise.resolve(new Response("ok"));
  return new Promise((resolve) => {
    releaseUpload = () => resolve(new Response("ok"));
  });
}

const originalFetch = window.fetch;
window.fetch = function fetch(input, init) {
  const address = input instanceof Request ? input.url : String(input);
  const frame = address.match(/^\/frame\/(\d+)/)?.[1];
  if (frame !== undefined) return receiveFrame(Number(frame));
  if (address === "/error") {
    fail(String(init?.body));
    return new Promise(() => {});
  }
  if (address === "/done") return Promise.resolve(new Response("ok"));
  return originalFetch.call(window, input, init);
};

function seek(frame: number): Promise<HTMLCanvasElement | null> {
  if (failure) return Promise.reject(failure);
  if (frame === lastFrame && frame === wantedFrame) return Promise.resolve(picture);
  wantedFrame = frame;
  const drawn = new Promise<HTMLCanvasElement | null>((resolve, reject) => {
    waiters.push({ frame, resolve, reject });
  });
  const release = releaseUpload;
  releaseUpload = undefined;
  release?.();
  return drawn;
}

function info(): FilmInfo {
  const film = window.FILM ?? {};
  const fps = film.fps || 30;
  const frames = film.frames || Math.round((film.seconds || 10) * fps);
  const secondsPerBeat = film.bpm || film.beats ? film.beat || 1 : 1;
  const toMarks = (moments: Record<string, unknown> | undefined, unit: number) =>
    Object.entries(moments && typeof moments === "object" ? moments : {}).flatMap(([label, at]) =>
      typeof at === "number" && at >= 0 ? [{ label, t: at * unit }] : [],
    );
  return {
    width: film.width || picture?.width,
    height: film.height || picture?.height,
    fps,
    frames,
    marks: [...toMarks(film.T, 1), ...toMarks(film.at, secondsPerBeat)]
      .filter((mark) => mark.t <= frames / fps + 0.01)
      .toSorted((a, b) => a.t - b.t),
  };
}

window.__cutroomFilm = { seek, info };
