import { query } from "./dom.ts";

const MARGIN = 10;
const GAP = 6;

const popover = (): HTMLElement => query("#popover");

export const isPopoverOpen = (): boolean => !popover().hidden;

export function closePopover(): void {
  popover().hidden = true;
}

/** Opens next to an element, on the side with more room. */
export function openPopover(anchor: Element, ...content: (Node | string)[]): void {
  const element = popover();
  const { left, right, top, bottom } = anchor.getBoundingClientRect();
  const isRightHalf = left > innerWidth / 2;
  const isLowerHalf = top > innerHeight / 2;
  element.replaceChildren(...content);
  element.hidden = false;
  element.style.left = isRightHalf ? "" : `${Math.max(MARGIN, left)}px`;
  element.style.right = isRightHalf ? `${Math.max(MARGIN, innerWidth - right)}px` : "";
  element.style.top = isLowerHalf ? "" : `${bottom + GAP}px`;
  element.style.bottom = isLowerHalf ? `${innerHeight - top + GAP}px` : "";
  element.style.maxHeight = `${(isLowerHalf ? top : innerHeight - bottom) - GAP - MARGIN}px`;
  element.querySelector<HTMLElement>("input, textarea")?.focus();
}

/** A click outside and Escape close it, before anything else on the page sees them. */
export function initPopover(): void {
  const capture = { capture: true };
  addEventListener(
    "pointerdown",
    ({ target }) => {
      if (isPopoverOpen() && target instanceof Node && !popover().contains(target)) closePopover();
    },
    capture,
  );
  addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !isPopoverOpen()) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      closePopover();
    },
    capture,
  );
}
