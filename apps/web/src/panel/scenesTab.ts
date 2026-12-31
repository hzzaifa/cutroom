import type { ClipInput } from "@cutroom/contracts/operations";
import { addClip, run } from "../editor/actions.ts";
import { editor, thumbnailUrl } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { emptyState, itemImage, panelItem } from "./panelItem.ts";

const NEW_TEXT: ClipInput = { type: "text", text: "Your words", dur: 2.5 };
const NEW_SHAPE: ClipInput = { type: "shape", w: 400, h: 400, fill: "#ff6b3d", dur: 2.5 };

const addButton = (label: string, clip: ClipInput): HTMLElement =>
  h("button", { class: "button", onclick: run(() => addClip(clip)) }, label);

export function scenesTab(): Child[] {
  const names = Object.keys(editor.project.scenes);
  return [
    h("div", { class: "row" }, addButton("Add text", NEW_TEXT), addButton("Add shape", NEW_SHAPE)),
    names.map(sceneItem),
    !names.length &&
      emptyState(
        "Scenes are shots that your agent writes as code. Ask for one, for example: “Make a 3 second opener that says Ship it.”",
      ),
  ];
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
  });
}
