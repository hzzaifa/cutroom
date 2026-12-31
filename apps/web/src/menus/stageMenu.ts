import type { Clip } from "@cutroom/contracts/project";
import { deleteSelection, run } from "../editor/actions.ts";
import { pause } from "../editor/playback.ts";
import { selectClips, selectInScene } from "../editor/selection.ts";
import { editor, openSceneClip } from "../editor/state.ts";
import { openMenuAt, type MenuEntry } from "../lib/popover.ts";
import { clipAt, hasOwnText, layerAt, type LayerHit } from "../stage/hitTest.ts";
import { retypeClip, retypeLayer, stopTyping } from "../stage/retype.ts";
import { isOnScreen, toFramePoint } from "../stage/viewport.ts";
import { openClipMenu } from "./clipMenu.ts";
import { openEmptyMenu } from "./emptyMenus.ts";

export function openStageMenu(event: MouseEvent): void {
  stopTyping();
  pause();
  const { time } = editor;
  const scene = openSceneClip();
  const layer = scene && isOnScreen(scene) ? layerAt(scene, event) : null;
  if (scene && layer) {
    openLayerMenu(event, scene, layer);
    return;
  }
  const clip = clipAt(event);
  if (clip) {
    openClipMenu(event, clip, { time, first: [openItem(clip)] });
    return;
  }
  selectClips([]);
  const [x, y] = toFramePoint(event);
  openEmptyMenu(event, { time, x: Math.round(x), y: Math.round(y) });
}

function openItem(clip: Clip): MenuEntry {
  if (clip.type === "text") return ["Edit text", () => retypeClip(clip)];
  return clip.type === "scene" && ["Open scene", () => selectInScene(clip.id)];
}

function openLayerMenu(event: MouseEvent, scene: Clip, layer: LayerHit): void {
  selectInScene(scene.id, { n: layer.n, name: layer.name });
  openMenuAt(event, [
    hasOwnText(layer.element) && ["Edit text", () => retypeLayer(scene, layer)],
    ["Delete", run(deleteSelection), "⌫"],
    "line",
    ["Close scene", () => selectClips([scene.id])],
  ]);
}
