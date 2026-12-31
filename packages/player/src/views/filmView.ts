import type {} from "../runtime/globals.ts";
import { createElement } from "../dom.ts";
import { clamp } from "../math.ts";
import { requireAsset, whenLoaded, type CreateView } from "./view.ts";

const BOX_CSS = "position:absolute;inset:0;width:100%;height:100%;border:0;display:block";

/** A finished film page draws in a hidden frame. We copy each picture it makes onto our canvas. */
export const createFilmView: CreateView = (context, clip, parent, maybeAsset) => {
  const asset = requireAsset(clip, maybeAsset);
  const element = createElement("div", BOX_CSS);
  const canvas = createElement(
    "canvas",
    "width:100%;height:100%;object-fit:contain;display:block",
    element,
  );
  const frame = createElement(
    "iframe",
    `position:absolute;left:0;top:0;width:${asset.w || 640}px;height:${asset.h || 640}px;border:0;opacity:0;pointer-events:none`,
    element,
  );

  const paint = (picture: HTMLCanvasElement | null) => {
    if (!picture) return;
    if (canvas.width !== picture.width || canvas.height !== picture.height) {
      canvas.width = picture.width;
      canvas.height = picture.height;
    }
    canvas.getContext("2d")?.drawImage(picture, 0, 0);
  };
  const show = async (frameNumber: number) => {
    const film = frame.contentWindow?.__cutroomFilm;
    if (!film) throw new Error("the film page did not load: import it again");
    paint(await film.seek(frameNumber));
  };

  /* While editing, only the newest request counts: skip the frames we were too slow for. */
  let wanted: number | null = null;
  let busy = false;
  const showLatest = async (frameNumber: number) => {
    wanted = frameNumber;
    if (busy) return;
    busy = true;
    while (wanted !== null) {
      const next: number = wanted;
      wanted = null;
      await show(next).catch(() => {});
    }
    busy = false;
  };

  const ready = whenLoaded(frame).then(() => show(0));
  frame.src = `/film/${context.project.slug}/${asset.id}/${asset.page}?render=0`;
  parent.append(element);

  let lastFrame = -1;
  return {
    element,
    frame,
    ready,
    draw(_clip, { sourceTime }) {
      const exact = Math.floor(sourceTime * (asset.fps || 30) + 1e-3);
      const frameNumber = clamp(exact, 0, (asset.frames || 1) - 1);
      if (frameNumber === lastFrame) return;
      lastFrame = frameNumber;
      if (context.mode === "render") return show(frameNumber);
      void showLatest(frameNumber);
    },
  };
};
