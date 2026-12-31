import type { ClipInput } from "@cutroom/contracts/operations";
import { h, type Child } from "../lib/dom.ts";

/** What the timeline looks for when something is dropped on it. */
export const CLIP_DRAG_TYPE = "application/x-cutroom";

interface PanelItemOptions {
  picture: Child;
  name: string;
  details: string;
  /** The clip it becomes when it is dropped on the timeline. Fonts don't become one. */
  clip: ClipInput | null;
  /** What "+" does. */
  add?: () => void;
}

export const panelItem = ({ picture, name, details, clip, add }: PanelItemOptions): HTMLElement =>
  h(
    "div",
    {
      class: "item",
      draggable: Boolean(clip),
      ondragstart: ({ dataTransfer }) =>
        dataTransfer?.setData(CLIP_DRAG_TYPE, JSON.stringify(clip)),
    },
    h("div", { class: "item-picture" }, picture),
    h(
      "div",
      { class: "item-text" },
      h("div", { title: name }, name),
      h("div", { class: "dim" }, details),
    ),
    add && h("button", { class: "add", title: "Add at the playhead", onclick: add }, "+"),
  );

export const itemImage = (src: string): HTMLElement => h("img", { src, alt: "", draggable: false });

export const emptyState = (text: string): HTMLElement => h("div", { class: "empty" }, text);
