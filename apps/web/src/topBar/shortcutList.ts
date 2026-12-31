import { h } from "../lib/dom.ts";
import { iconButton } from "../lib/icons.ts";
import { openPopover } from "../lib/popover.ts";

const KEYS: [key: string, action: string][] = [
  ["Space", "Play or pause"],
  ["← →", "One frame, with ⇧ ten"],
  ["↑ ↓", "Previous or next cut"],
  ["S", "Split"],
  ["⌫", "Delete, with ⇧ close the gap"],
  ["⌘D", "Duplicate"],
  ["⌘Z", "Undo, with ⇧ redo"],
  ["+ −", "Zoom the timeline"],
  ["N", "Pin a note for your agent"],
  ["Double-click", "Go inside a scene"],
  ["Esc", "Step back out"],
  ["⌘\\", "Hide or show the panels"],
  ["?", "This list"],
];

const button = iconButton("help", "Keyboard shortcuts (?)", () => openShortcutList());

export const createShortcutButton = (): HTMLElement => button;

export function openShortcutList(): void {
  openPopover(
    button,
    h("h2", {}, "Keyboard shortcuts"),
    h(
      "div",
      { class: "keys" },
      KEYS.map(([key, action]) => [h("span", {}, action), h("kbd", {}, key)]),
    ),
  );
}
