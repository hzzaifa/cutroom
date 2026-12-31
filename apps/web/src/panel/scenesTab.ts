import type { ClipInput } from "@cutroom/contracts/operations";
import type { Clip } from "@cutroom/contracts/project";
import { addClip, NEW_SHAPE, NEW_TEXT, run } from "../editor/actions.ts";
import { seek } from "../editor/playback.ts";
import { change } from "../editor/project.ts";
import { selectClips } from "../editor/selection.ts";
import { editor, thumbnailUrl } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { emptyState } from "./emptyState.ts";
import { itemImage, panelItem } from "./panelItem.ts";

const addButton = (label: string, clip: ClipInput): HTMLElement =>
  h("button", { class: "button", onclick: run(() => addClip(clip)) }, label);

export function scenesTab(): Child[] {
  const names = Object.keys(editor.project.scenes);
  return [
    h("div", { class: "row" }, addButton("Add text", NEW_TEXT), addButton("Add shape", NEW_SHAPE)),
    names.map(sceneItem),
    !names.length && emptyState("scenes", "No scenes yet"),
  ];
}

function show({ id, start }: Clip): void {
  selectClips([id]);
  seek(start);
}

function sceneItem(name: string): HTMLElement {
  const { slug, clips, scenes } = editor.project;
  const uses = clips.filter(({ src }) => src === name);
  const [first] = uses;
  const clip: ClipInput = { type: "scene", src: name };
  return panelItem({
    picture: first
      ? itemImage(thumbnailUrl(slug, first, first.dur * 0.6, { version: scenes[name]?.hash ?? "" }))
      : "html",
    name,
    details: uses.length ? `${uses.length} on the timeline` : "Not used",
    clip,
    add: run(() => addClip(clip)),
    menu: [
      first && ["Show on timeline", () => show(first)],
      !first && ["Delete", () => change({ op: "deleteScene", name }, { label: "Delete scene" })],
    ],
  });
}
