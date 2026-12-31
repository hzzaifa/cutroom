import { h, query } from "./dom.ts";

const MARGIN = 10;
const GAP = 6;

const popover = (): HTMLElement => query("#popover");

export const isPopoverOpen = (): boolean => !popover().hidden;

export function closePopover(): void {
  popover().hidden = true;
}

/** Opens next to an element, on the side with more room. */
export function openPopover(
  anchor: Pick<Element, "getBoundingClientRect">,
  ...content: (Node | string)[]
): void {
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

/** `keys` shows the shortcut that does the same. */
export type MenuItem = [label: string, run: () => void, keys?: string] | "line";
/** `false` leaves an item out. */
export type MenuEntry = MenuItem | false | undefined;

/** Lines only stand between items, whatever was left out around them. */
const tidyLines = (entries: MenuEntry[]): MenuItem[] =>
  entries
    .filter((entry) => entry !== false && entry !== undefined)
    .filter(
      (item, index, all) =>
        item !== "line" || (index > 0 && index < all.length - 1 && all[index + 1] !== "line"),
    );

export const pointAsAnchor = ({ clientX, clientY }: MouseEvent) => ({
  getBoundingClientRect: () => new DOMRect(clientX, clientY),
});

/** Opens a menu for a right click, instead of the browser's. */
export function openMenuAt(event: MouseEvent, items: MenuEntry[]): void {
  event.preventDefault();
  event.stopPropagation();
  openMenu({ x: event.clientX, y: event.clientY }, items);
}

/** A menu at the pointer, or under a button. */
export function openMenu(at: { x: number; y: number }, entries: MenuEntry[]): void {
  const menu = h(
    "div",
    { class: "menu", role: "menu" },
    tidyLines(entries).map((item) => {
      if (item === "line") return h("hr");
      const [label, run, keys] = item;
      const onclick = () => {
        closePopover();
        run();
      };
      return h("button", { role: "menuitem", onclick }, label, keys && h("kbd", {}, keys));
    }),
  );
  menu.onkeydown = moveWithArrows;
  openPopover({ getBoundingClientRect: () => new DOMRect(at.x, at.y) }, menu);
  const element = popover();
  Object.assign(element.style, { right: "", bottom: "", maxHeight: "" });
  element.style.left = `${Math.min(at.x, innerWidth - element.offsetWidth - MARGIN)}px`;
  element.style.top = `${Math.min(at.y, innerHeight - element.offsetHeight - MARGIN)}px`;
  menu.querySelector("button")?.focus({ focusVisible: false } as FocusOptions);
}

function moveWithArrows(event: KeyboardEvent): void {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const buttons = [...popover().querySelectorAll("button")];
  const index = buttons.findIndex((button) => button === document.activeElement);
  buttons.at((index + step) % buttons.length)?.focus();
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
