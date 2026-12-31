import type { Clip } from "@cutroom/contracts/project";
import { seek } from "../editor/playback.ts";
import { selectInScene } from "../editor/selection.ts";
import { clipEnd, editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import { layersOf } from "../stage/viewport.ts";

const MAX_LAYERS = 80;
/** Where to look at a clip: its entrances are over by then. */
export const SETTLED = 0.6;

export function layerList(clip: Clip): HTMLElement[] {
  const layers = layersOf(clip);
  if (!layers.length) {
    return [h("div", { class: "dim" }, "Move the playhead onto this clip to see its layers.")];
  }
  return layers.slice(0, MAX_LAYERS).map(({ n, name, text }) => {
    const select = () => {
      const isVisible = editor.time >= clip.start && editor.time < clipEnd(clip);
      if (!isVisible) seek(clip.start + clip.dur * SETTLED);
      selectInScene(clip.id, { n, name });
    };
    return h(
      "button",
      { class: `layer${editor.layer?.n === n ? " on" : ""}`, onclick: select },
      h("span", {}, name),
      h("span", { class: "dim" }, text),
    );
  });
}
