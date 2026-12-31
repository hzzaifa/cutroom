/** Where the video sits on screen, and where its clips and layers are drawn. */
import type { Clip, KeyframeProperty } from "@cutroom/contracts/project";
import type { DrawnLayer } from "@cutroom/contracts/runtime";
import { valueAt } from "@cutroom/player/keyframes";
import { clamp } from "@cutroom/player/math";
import type { ClipView } from "@cutroom/player/player";
import { matrixOnScreen, parentTransform } from "@cutroom/player/transform";
import { editor, SAME_TIME } from "../editor/state.ts";
import { query } from "../lib/dom.ts";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Point = Pick<MouseEvent, "clientX" | "clientY">;

const MARGIN = 48;

export const viewport = { zoom: 1, x: 0, y: 0 };

export const stageElement = (): HTMLElement => query("#stage");
export const overlayElement = (): HTMLElement => query("#overlay");

export function fitViewport(): void {
  const { clientWidth, clientHeight } = stageElement();
  const { width, height } = editor.project;
  const zoom = Math.min((clientWidth - MARGIN) / width, (clientHeight - MARGIN) / height);
  viewport.zoom = zoom;
  viewport.x = Math.round((clientWidth - width * zoom) / 2);
  viewport.y = Math.round((clientHeight - height * zoom) / 2);
  Object.assign(query("#view").style, {
    left: `${viewport.x}px`,
    top: `${viewport.y}px`,
    width: `${width}px`,
    height: `${height}px`,
    transform: `scale(${zoom})`,
  });
}

/** The playhead as a time inside a clip. */
export const timeInClip = (clip: Clip): number => clamp(editor.time - clip.start, 0, clip.dur);

export const currentValue = (clip: Clip, property: KeyframeProperty): number =>
  valueAt(clip, property, timeInClip(clip));

export const isOnScreen = (clip: Clip): boolean =>
  editor.time >= clip.start - SAME_TIME && editor.time < clip.start + clip.dur - SAME_TIME;

export const viewOf = (clip: Clip): ClipView | undefined => editor.player.view(clip.id);

const sceneDocument = (clip: Clip): Document | null | undefined =>
  viewOf(clip)?.frame?.contentDocument;

export const layersOf = (clip: Clip): DrawnLayer[] =>
  editor.player.sceneRuntime(clip.id)?.layers() ?? [];

export const layerElement = (clip: Clip, n: number): HTMLElement | SVGElement | null =>
  sceneDocument(clip)?.querySelector<HTMLElement | SVGElement>(`[data-cr="${n}"]`) ?? null;

/** A clip's box, relative to the stage. */
export function clipBox(clip: Clip): Box | null {
  const view = viewOf(clip);
  if (!view) return null;
  const { x, y, width, height } = (view.textElement ?? view.element).getBoundingClientRect();
  const stage = stageElement().getBoundingClientRect();
  return { x: x - stage.x, y: y - stage.y, width, height };
}

/** How a clip is moved right now, around the centre of the frame. */
const matrixOf = (clip: Clip): DOMMatrix => matrixOnScreen(editor.player.wrapper(clip.id));

function transformPoint(matrix: DOMMatrix, x: number, y: number): [x: number, y: number] {
  const point = new DOMPoint(x, y).matrixTransform(matrix);
  return [point.x / point.w, point.y / point.w];
}

const scaleOf = ({ a, b, c, d }: DOMMatrix): number => Math.sqrt(Math.abs(a * d - b * c));

/** A movement on screen, in the pixels that the clip's x and y count in. */
export function toClipMovement(clip: Clip, dx: number, dy: number): [dx: number, dy: number] {
  const groups = matrixOnScreen(editor.player.wrapper(clip.id)?.parentElement);
  const parent = groups
    .multiply(new DOMMatrix(parentTransform(editor.project, clip, editor.time)))
    .inverse();
  const [originX, originY] = transformPoint(parent, 0, 0);
  const [x, y] = transformPoint(parent, dx / viewport.zoom, dy / viewport.zoom);
  return [x - originX, y - originY];
}

/** A layer's box, relative to the stage: scene pixels moved the way the clip is. */
export function layerBox(clip: Clip, n: number): Box | null {
  const element = layerElement(clip, n);
  if (!element) return null;
  const { x, y, width, height } = element.getBoundingClientRect();
  const { project } = editor;
  const matrix = matrixOf(clip);
  const scale = scaleOf(matrix);
  const [centreX, centreY] = transformPoint(
    matrix,
    x + width / 2 - project.width / 2,
    y + height / 2 - project.height / 2,
  );
  const left = centreX + project.width / 2 - (width * scale) / 2;
  const top = centreY + project.height / 2 - (height * scale) / 2;
  return {
    x: viewport.x + left * viewport.zoom,
    y: viewport.y + top * viewport.zoom,
    width: width * scale * viewport.zoom,
    height: height * scale * viewport.zoom,
  };
}

/** A point on screen, in pixels of the video from the centre of the frame. */
export function toFramePoint({ clientX, clientY }: Point): [x: number, y: number] {
  const stage = stageElement().getBoundingClientRect();
  const { width, height } = editor.project;
  return [
    (clientX - stage.x - viewport.x) / viewport.zoom - width / 2,
    (clientY - stage.y - viewport.y) / viewport.zoom - height / 2,
  ];
}

/** A point on screen as a point inside the scene: `layerBox` the other way around. */
function toScenePoint(clip: Clip, point: Point): [x: number, y: number] {
  const { width, height } = editor.project;
  const [x, y] = transformPoint(matrixOf(clip).inverse(), ...toFramePoint(point));
  return [x + width / 2, y + height / 2];
}

/** Every layer under a point, front to back. */
export function layerElementsAt(
  clip: Clip,
  clientX: number,
  clientY: number,
): (HTMLElement | SVGElement)[] {
  const elements = sceneDocument(clip)?.elementsFromPoint(
    ...toScenePoint(clip, { clientX, clientY }),
  );
  return (elements ?? []).flatMap(
    (element) => element.closest<HTMLElement | SVGElement>("[data-cr]") ?? [],
  );
}
