import type { Clip } from "@cutroom/contracts/project";
import { createElement } from "../dom.ts";
import { hasValue } from "../keyframes.ts";
import { clamp } from "../math.ts";
import { fitBox } from "./fitBox.ts";
import { mediaUrl, requireAsset, type CreateView } from "./view.ts";

const BOX_CSS = "position:relative;overflow:hidden";
const FILL_CSS = "width:100%;height:100%;display:block";
const DEFAULT_SHAPE = { w: 400, h: 400 };

/** How far the preview's video may drift from the sound before we pull it back, in seconds. */
const MAX_DRIFT = 0.18;

const setFit = (element: HTMLElement, clip: Clip) => {
  element.style.objectFit = clip.fit || "contain";
};

export const createImageView: CreateView = (context, clip, parent, maybeAsset) => {
  const asset = requireAsset(clip, maybeAsset);
  const element = createElement("div", BOX_CSS, parent);
  const image = createElement("img", FILL_CSS, element);
  image.src = mediaUrl(context.project, asset);
  return {
    element,
    ready: image.decode().catch(() => {
      throw new Error(`could not load ${asset.name}`);
    }),
    draw(current) {
      fitBox(element, current, context.project, asset);
      setFit(image, current);
    },
  };
};

/** An export shows frames that ffmpeg took out of the file: exact, where <video> only comes close. */
export const createPlateView: CreateView = (context, clip, parent, maybeAsset) => {
  const asset = requireAsset(clip, maybeAsset);
  const element = createElement("div", BOX_CSS, parent);
  const image = createElement("img", FILL_CSS, element);
  let lastUrl: string | undefined;
  return {
    element,
    ready: Promise.resolve(),
    draw(current, { clipTime, sourceTime }) {
      fitBox(element, current, context.project, asset);
      setFit(image, current);
      const query = new URLSearchParams(
        hasValue(current, "time")
          ? { t: sourceTime.toFixed(4) }
          : { f: String(Math.round(clipTime * context.project.fps)) },
      );
      if (context.snapshot) query.set("snap", context.snapshot);
      const url = `/plate/${context.project.slug}/${clip.id}?${query}`;
      if (url === lastUrl) return;
      lastUrl = url;
      image.src = url;
      return image.decode();
    },
  };
};

export const createVideoView: CreateView = (context, clip, parent, maybeAsset) => {
  const asset = requireAsset(clip, maybeAsset);
  const element = createElement("div", BOX_CSS, parent);
  const video = createElement("video", FILL_CSS, element);
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const ready = new Promise<void>((resolve, reject) => {
    video.addEventListener("loadeddata", () => resolve(), { once: true });
    video.addEventListener("error", () => reject(new Error(`Chrome can't play ${asset.name}`)), {
      once: true,
    });
  });
  video.src = mediaUrl(context.project, asset);

  return {
    element,
    ready,
    stop: () => video.pause(),
    draw(current, { sourceTime }) {
      fitBox(element, current, context.project, asset);
      setFit(video, current);
      video.playbackRate = clamp(current.speed || 1, 0.1, 10);
      const drift = Math.abs(video.currentTime - sourceTime);
      if (!context.playing || hasValue(current, "time")) {
        video.pause();
        if (drift > 0.01 && !(context.playing && video.seeking)) video.currentTime = sourceTime;
      } else if (video.paused) {
        video.currentTime = sourceTime;
        video.play().catch(() => {});
      } else if (drift > MAX_DRIFT) video.currentTime = sourceTime;
    },
  };
};

export const createShapeView: CreateView = (context, _clip, parent) => {
  const element = createElement("div", BOX_CSS, parent);
  return {
    element,
    ready: Promise.resolve(),
    draw(current) {
      const { width: w, height: h } = context.project;
      fitBox(element, current, context.project, current.adjust ? { w, h } : DEFAULT_SHAPE);
      element.style.background = current.fill || (current.adjust ? "none" : "#ffffff");
    },
  };
};

/** The clips in a group are drawn next to this, in the same wrapper. */
export const createGroupView: CreateView = (_context, _clip, parent) => ({
  element: createElement("div", "position:absolute;inset:0", parent),
  ready: Promise.resolve(),
  draw() {},
});
