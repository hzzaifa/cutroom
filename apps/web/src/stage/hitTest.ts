import type { Clip } from "@cutroom/contracts/project";
import { nameOfElement } from "@cutroom/player/runtime/elementName";
import { editor, findTrack, type LayerSelection } from "../editor/state.ts";
import { clipBox, layerElementsAt, stageElement } from "./viewport.ts";

export interface LayerHit extends LayerSelection {
  element: HTMLElement | SVGElement;
  /** It fills the frame, like a background. */
  isBackdrop: boolean;
}

/** A layer that covers this much of the frame is a backdrop. */
const BACKDROP_SHARE = 0.92;

function isBackdrop(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width * height >= editor.project.width * editor.project.height * BACKDROP_SHARE;
}

/** The front layer under the pointer. Backdrops only count when there is nothing else. */
export function layerAt(clip: Clip, { clientX, clientY }: MouseEvent): LayerHit | null {
  const elements = layerElementsAt(clip, clientX, clientY);
  const element = elements.find((candidate) => !isBackdrop(candidate)) ?? elements[0];
  if (!element) return null;
  return {
    n: Number(element.dataset.cr),
    name: nameOfElement(element),
    element,
    isBackdrop: isBackdrop(element),
  };
}

/** The front clip under the pointer, or else the scene at the back. */
export function clipAt(event: MouseEvent): Clip | null {
  const clips = editor.player.clipsAt(editor.time).filter((clip) => !findTrack(clip.track)?.locked);
  const stage = stageElement().getBoundingClientRect();
  const x = event.clientX - stage.x;
  const y = event.clientY - stage.y;
  const isHit = (clip: Clip) => {
    /* They cover the frame, so nothing behind them could be clicked. */
    if (clip.type === "group" || clip.adjust) return false;
    if (clip.type === "scene") return Boolean(layerAt(clip, event));
    const box = clipBox(clip);
    if (!box) return false;
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  };
  return (
    clips.find(isHit) ?? clips.findLast(({ type }) => type === "scene" || type === "film") ?? null
  );
}

export const hasOwnText = (element: Element): boolean =>
  [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
  );
