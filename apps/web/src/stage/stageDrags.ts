/** Moving and scaling on the canvas. The picture follows at once, and is saved at the end. */
import type { Clip } from "@cutroom/contracts/project";
import { clipTransform, parentTransform } from "@cutroom/player/transform";
import { startDrag } from "../editor/drag.ts";
import { applyOperations } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import { roundTo } from "../lib/time.ts";
import type { LayerHit } from "./hitTest.ts";
import { keyframedPatch } from "./keyframedPatch.ts";
import { drawOverlay } from "./overlay.ts";
import {
  clipBox,
  currentValue,
  overlayElement,
  stageElement,
  timeInClip,
  toClipMovement,
  viewport,
} from "./viewport.ts";

/** How close to the centre a clip snaps to it, in screen pixels. */
const CENTRE_SNAP = 9;
/** How close to its original size a clip snaps to it. */
const SCALE_SNAP = 0.02;
const MIN_SCALE = 0.02;

/** With shift held, movement keeps to one direction. */
function constrain(dx: number, dy: number, { shiftKey }: PointerEvent): [dx: number, dy: number] {
  if (!shiftKey) return [dx, dy];
  return Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
}

function preview(clip: Clip, values: { x?: number; y?: number; scale?: number }): void {
  const wrapper = editor.player.wrapper(clip.id);
  if (!wrapper) return;
  const placement = {
    x: currentValue(clip, "x"),
    y: currentValue(clip, "y"),
    scale: currentValue(clip, "scale"),
    rotation: currentValue(clip, "rotation"),
    ...values,
  };
  wrapper.style.transform =
    parentTransform(editor.project, clip, editor.time) +
    clipTransform(clip, timeInClip(clip), placement);
  drawOverlay();
}

export function startMove(start: PointerEvent, clip: Clip): void {
  const origin = { x: currentValue(clip, "x"), y: currentValue(clip, "y") };
  const guides = createCentreGuides();
  let position: { x: number; y: number } | undefined;

  startDrag(start, {
    move(dx, dy, event) {
      const [moveX, moveY] = toClipMovement(clip, ...constrain(dx, dy, event));
      const snap = (value: number) =>
        Math.abs(value) < CENTRE_SNAP / viewport.zoom ? 0 : Math.round(value);
      const x = snap(origin.x + moveX);
      const y = snap(origin.y + moveY);
      guides.show(x === 0, y === 0);
      position = { x, y };
      preview(clip, position);
    },
    async end() {
      guides.remove();
      if (!position) return;
      const patch = keyframedPatch(clip, position);
      await applyOperations([{ op: "updateClip", id: clip.id, patch }], { label: "Move" });
    },
  });
}

/** Two lines that show when a clip is centred. */
function createCentreGuides() {
  const { x, y, zoom } = viewport;
  const width = editor.project.width * zoom;
  const height = editor.project.height * zoom;
  const line = (style: string) => h("div", { class: "guide", hidden: true, style });
  const vertical = line(`left:${x + width / 2}px;top:${y}px;width:1px;height:${height}px`);
  const horizontal = line(`left:${x}px;top:${y + height / 2}px;width:${width}px;height:1px`);
  overlayElement().append(vertical, horizontal);
  return {
    show(isCentredX: boolean, isCentredY: boolean) {
      vertical.hidden = !isCentredX;
      horizontal.hidden = !isCentredY;
    },
    remove() {
      vertical.remove();
      horizontal.remove();
    },
  };
}

export function startScale(start: PointerEvent, clip: Clip): void {
  const box = clipBox(clip);
  if (!box) return;
  const stage = stageElement().getBoundingClientRect();
  const centreX = stage.x + box.x + box.width / 2;
  const centreY = stage.y + box.y + box.height / 2;
  const distance = ({ clientX, clientY }: PointerEvent) =>
    Math.hypot(clientX - centreX, clientY - centreY);
  const startDistance = distance(start);
  const startScaleValue = currentValue(clip, "scale");
  let scale: number | undefined;

  startDrag(start, {
    move(_dx, _dy, event) {
      const wanted = roundTo((startScaleValue * distance(event)) / startDistance, 3);
      scale = Math.abs(wanted - 1) < SCALE_SNAP ? 1 : Math.max(MIN_SCALE, wanted);
      preview(clip, { scale });
    },
    async end() {
      if (scale === undefined) return;
      const patch = keyframedPatch(clip, { scale });
      await applyOperations([{ op: "updateClip", id: clip.id, patch }], { label: "Scale" });
    },
  });
}

/** Moves an element of a scene through CSS `translate`, which its animations leave alone. */
export function startLayerMove(start: PointerEvent, clip: Clip, layer: LayerHit): void {
  if (layer.isBackdrop) return;
  const { element } = layer;
  const [originX, originY] = readTranslate(element);
  const zoom = viewport.zoom * (currentValue(clip, "scale") || 1);
  let translate: string | undefined;

  startDrag(start, {
    move(dx, dy, event) {
      const [moveX, moveY] = constrain(dx, dy, event);
      translate = `${Math.round(originX + moveX / zoom)}px ${Math.round(originY + moveY / zoom)}px`;
      element.style.translate = translate;
      drawOverlay();
    },
    async end() {
      if (translate === undefined) return;
      await applyOperations(
        [{ op: "editLayer", clip: clip.id, n: layer.n, style: { translate } }],
        { label: "Move layer" },
      );
    },
  });
}

export function readTranslate(element: Element): [x: number, y: number] {
  const { translate } = getComputedStyle(element);
  if (translate === "none") return [0, 0];
  const [x = 0, y = 0] = translate.split(" ").map(parseFloat);
  return [x, y];
}
