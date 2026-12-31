/** The canvas: pick, move and scale clips, or go inside a scene and work on its elements. */
import { isMenuPress } from "../editor/drag.ts";
import { on } from "../editor/events.ts";
import { pause } from "../editor/playback.ts";
import { selectClips, selectInScene } from "../editor/selection.ts";
import { editor, findClip, findTrack, isLoaded, openSceneClip } from "../editor/state.ts";
import { h, query } from "../lib/dom.ts";
import { openStageMenu } from "../menus/stageMenu.ts";
import { clipAt, hasOwnText, layerAt } from "./hitTest.ts";
import { drawOverlay, setHoveredLayer } from "./overlay.ts";
import { retypeClip, retypeLayer, stopTyping } from "./retype.ts";
import { startLayerMove, startMove } from "./stageDrags.ts";
import { fitViewport, isOnScreen, overlayElement, stageElement } from "./viewport.ts";

/** Scenes load and animate on their own, so the outlines are checked now and then. */
const REDRAW_INTERVAL = 400;

export function initStage(): void {
  const fit = () => {
    if (!isLoaded()) return;
    fitViewport();
    drawOverlay();
  };
  new ResizeObserver(fit).observe(stageElement());
  on("layout", fit);
  on("change", fit);
  on("play", drawOverlay);
  on("select", () => {
    drawOverlay();
    drawCrumb();
  });
  on("time", () => {
    if (!editor.isPlaying) drawOverlay();
  });
  setInterval(() => {
    if (!editor.isPlaying && !editor.drags) drawOverlay();
  }, REDRAW_INTERVAL);

  const overlay = overlayElement();
  overlay.addEventListener("pointerdown", press);
  overlay.addEventListener("dblclick", open);
  overlay.addEventListener("contextmenu", openStageMenu);
  overlay.addEventListener("pointerleave", () => setHoveredLayer(null));
  overlay.addEventListener("pointermove", (event) => {
    if (editor.drags || editor.isPlaying || !isLoaded()) return;
    const scene = openSceneClip();
    setHoveredLayer(scene && isOnScreen(scene) ? layerAt(scene, event) : null);
  });
}

function press(event: PointerEvent): void {
  if (isMenuPress(event) || stopTyping()) return;
  pause();
  const scene = openSceneClip();
  if (scene && isOnScreen(scene)) {
    const layer = layerAt(scene, event);
    if (!layer) return selectClips([]);
    if (editor.layer?.n !== layer.n) selectInScene(scene.id, { n: layer.n, name: layer.name });
    return startLayerMove(event, scene, layer);
  }

  const clip = clipAt(event);
  if (!clip) return selectClips([]);
  if (event.shiftKey) return selectClips([...editor.selection, clip.id]);
  if (!editor.selection.has(clip.id)) selectClips([clip.id]);
  if (!findTrack(clip.track)?.locked) startMove(event, clip);
}

/** A double click goes inside a scene. On words, it lets them be typed over. */
function open(event: MouseEvent): void {
  const clip = findClip(editor.openScene) ?? clipAt(event);
  if (clip?.type === "text") return retypeClip(clip);
  if (clip?.type !== "scene") return;
  const layer = layerAt(clip, event);
  selectInScene(clip.id, layer && { n: layer.n, name: layer.name });
  if (layer && hasOwnText(layer.element)) retypeLayer(clip, layer);
}

/** Shows which scene is open, and what to do there. */
function drawCrumb(): void {
  const crumb = query("#crumb");
  const scene = openSceneClip();
  if (!scene) return crumb.replaceChildren();
  crumb.replaceChildren(
    h("button", { onclick: () => selectClips([scene.id]) }, scene.name),
    h("span", {}, "›"),
    h("span", {}, editor.layer?.name ?? "click an element, double-click its words to retype"),
  );
}
