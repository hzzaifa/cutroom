import type { DrawnLayer, LayerAnimation, Rect } from "@cutroom/contracts/runtime";
import { nameOfElement } from "./elementName.ts";

const INVISIBLE = /^(br|defs|script|style|source)$/i;
const MAX_TEXT = 200;

const splitList = (value: string): string[] => value.split(",").map((part) => part.trim());

const toSeconds = (value: string): number =>
  value.endsWith("ms") ? parseFloat(value) / 1000 : parseFloat(value) || 0;

/** CSS repeats the shorter lists, so three names can share one duration. */
const cycle = <T>(list: T[], index: number, fallback: T): T =>
  list[index % list.length] ?? fallback;

function readAnimations(style: CSSStyleDeclaration): LayerAnimation[] {
  const names = splitList(style.animationName);
  if (names[0] === "none") return [];
  const delays = splitList(style.animationDelay).map(toSeconds);
  const durations = splitList(style.animationDuration).map(toSeconds);
  const counts = splitList(style.animationIterationCount);
  return names.map((name, index) => ({
    name,
    delay: cycle(delays, index, 0),
    dur: cycle(durations, index, 0),
    count: cycle(counts, index, "1"),
  }));
}

function readText(element: Element): string | undefined {
  const onlyText = [...element.children].every((child) => child.tagName === "BR");
  if (!onlyText || !(element instanceof HTMLElement)) return undefined;
  return element.innerText.trim().slice(0, MAX_TEXT);
}

/** What is on the canvas, for the layer list, the animation lanes and the agent. */
export function describeDrawnLayers(): DrawnLayer[] {
  const elements = [...document.querySelectorAll<HTMLElement | SVGElement>("[data-cr]")];
  return elements
    .filter((element) => !INVISIBLE.test(element.tagName) && !element.closest("defs"))
    .map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return {
        n: Number(element.dataset.cr),
        tag: element.tagName.toLowerCase(),
        name: nameOfElement(element),
        text: readText(element),
        rect: [x, y, width, height].map((value) => Math.round(value * 10) / 10) as Rect,
        anims: readAnimations(getComputedStyle(element)),
      };
    });
}
