/** The outlines, handles and messages drawn over the video. */
import type { Clip } from "@cutroom/contracts/project";
import { editor, isLoaded, openSceneClip, selectedClips } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import type { LayerHit } from "./hitTest.ts";
import { startScale } from "./stageDrags.ts";
import { clipBox, isOnScreen, layerBox, overlayElement, viewOf, type Box } from "./viewport.ts";

const CORNERS = 4;
const MAX_PROBLEMS = 3;

let hoveredLayer: LayerHit | null = null;

export function setHoveredLayer(layer: LayerHit | null): void {
  hoveredLayer = layer;
  drawOverlay();
}

export function drawOverlay(): void {
  if (!isLoaded()) return;
  const overlay = overlayElement();
  for (const old of overlay.querySelectorAll(".box, .scene-problem")) old.remove();
  if (editor.isPlaying) return;
  overlay.append(...clipOutlines(), ...layerOutlines(), ...problemMessage());
}

function outline(box: Box | null, className = "", handles: HTMLElement[] = []): HTMLElement[] {
  if (!box) return [];
  const style = `left:${box.x - 1}px;top:${box.y - 1}px;width:${box.width + 2}px;height:${box.height + 2}px`;
  return [h("div", { class: `box ${className}`, style }, handles)];
}

function clipOutlines(): HTMLElement[] {
  const openScene = openSceneClip();
  return selectedClips()
    .filter((clip) => clip.type !== "audio" && isOnScreen(clip))
    .flatMap((clip) => {
      if (clip === openScene) return outline(clipBox(clip), "open");
      return outline(clipBox(clip), "", editor.selection.size === 1 ? scaleHandles(clip) : []);
    });
}

function layerOutlines(): HTMLElement[] {
  const clip = openSceneClip();
  if (!clip || !isOnScreen(clip)) return [];
  const { layer } = editor;
  const isHovering = hoveredLayer && hoveredLayer.n !== layer?.n;
  return [
    ...(isHovering && hoveredLayer ? outline(layerBox(clip, hoveredLayer.n), "hover") : []),
    ...(layer ? outline(layerBox(clip, layer.n)) : []),
  ];
}

const scaleHandles = (clip: Clip): HTMLElement[] =>
  Array.from({ length: CORNERS }, () =>
    h("i", {
      onpointerdown: (event) => {
        event.stopPropagation();
        startScale(event, clip);
      },
    }),
  );

function problemMessage(): HTMLElement[] {
  const problems = selectedClips()
    .flatMap((clip) => [
      editor.project.scenes[clip.src ?? ""]?.problem,
      viewOf(clip)?.error,
      ...(editor.player.sceneRuntime(clip.id)?.errors ?? []),
    ])
    .filter(Boolean);
  if (!problems.length) return [];
  const text = problems.slice(0, MAX_PROBLEMS).join("; ");
  return [h("div", { class: "scene-problem" }, `This scene has a problem: ${text}`)];
}
