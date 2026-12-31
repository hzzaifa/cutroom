/** Finds the words in the picture, so that they can be checked without looking. */
import type { TextOnScreen } from "@cutroom/contracts/runtime";
import type { Player } from "./player.ts";
import { matrixOnScreen } from "./transform.ts";

/** Fainter than this counts as not there yet. */
const MIN_OPACITY = 0.35;
const MAX_TEXT = 60;

/** The text in the frame right now, with its box in the project's pixels. */
export function findTextOnScreen(player: Player): TextOnScreen[] {
  const { width, height } = player.project;
  return player.clipsAt(player.time).flatMap((clip) => {
    const view = player.view(clip.id);
    const wrapper = player.wrapper(clip.id);
    if (!view || !wrapper || clip.adjust) return [];
    const matrix = matrixOnScreen(wrapper);
    const scale = Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
    const clipOpacity = opacityOf(wrapper);

    const inScene = view.sceneRuntime ? view.frame?.contentDocument : undefined;
    const elements = inScene
      ? [...inScene.querySelectorAll<HTMLElement>("[data-cr]")]
      : [view.textElement].filter((element) => element !== undefined);
    return elements.flatMap((element) => {
      const text = ownText(element, Boolean(inScene));
      if (!text || clipOpacity * opacityOf(element) < MIN_OPACITY) return [];
      const box = textBox(element);
      const size = parseFloat(getComputedStyle(element).fontSize) * scale;
      if (!inScene) return { clip: clip.id, text, size, box };
      /* A scene doesn't know how its clip is moved. */
      const corners = [
        [box[0], box[1]],
        [box[0] + box[2], box[1]],
        [box[0], box[1] + box[3]],
        [box[0] + box[2], box[1] + box[3]],
      ].map(([x = 0, y = 0]) => {
        const moved = new DOMPoint(x - width / 2, y - height / 2).matrixTransform(matrix);
        return [moved.x / moved.w + width / 2, moved.y / moved.w + height / 2] as const;
      });
      const left = Math.min(...corners.map(([x]) => x));
      const top = Math.min(...corners.map(([, y]) => y));
      const right = Math.max(...corners.map(([x]) => x));
      const bottom = Math.max(...corners.map(([, y]) => y));
      return { clip: clip.id, text, size, box: [left, top, right - left, bottom - top] as const };
    });
  });
}

function ownText(element: HTMLElement, inScene: boolean): string {
  const holdsText = [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
  );
  if (inScene && (!holdsText || /^(script|style)$/i.test(element.tagName))) return "";
  return (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_TEXT);
}

/** Around the letters, not the element, which is often as wide as the frame. */
function textBox(element: HTMLElement): readonly [number, number, number, number] {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  const { x, y, width, height } = range.getBoundingClientRect();
  return [x, y, width, height];
}

function opacityOf(element: HTMLElement): number {
  let opacity = 1;
  for (let current: HTMLElement | null = element; current; current = current.parentElement) {
    const style = getComputedStyle(current);
    if (style.visibility === "hidden" || style.display === "none") return 0;
    opacity *= Number(style.opacity);
  }
  return opacity;
}
