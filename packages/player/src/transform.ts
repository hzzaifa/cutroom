/** Where a clip is, as a CSS transform around the centre of the frame. */
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import { valueAt } from "./keyframes.ts";
import { clamp } from "./math.ts";
import { wiggleAt } from "./wiggle.ts";

export interface Placement {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

const PERSPECTIVE = 1600;
/** More than anybody needs, and an end to clips that follow each other in a circle. */
const MAX_PARENTS = 16;

/** Position from the clip's fields, keyframes and wiggle, without entrances and exits. */
export function placementAt(clip: Clip, time: number): Placement {
  const offset = wiggleAt(clip, time);
  return {
    x: valueAt(clip, "x", time) + offset.x,
    y: valueAt(clip, "y", time) + offset.y,
    scale: valueAt(clip, "scale", time) * (1 + offset.scale),
    rotation: valueAt(clip, "rotation", time) + offset.rotation,
  };
}

export function clipTransform(clip: Clip, time: number, placement: Placement): string {
  const { x, y, scale, rotation } = placement;
  const [tiltX, tiltY, skew] = (["tiltX", "tiltY", "skew"] as const).map((property) =>
    valueAt(clip, property, time),
  );
  const { anchorX = 0, anchorY = 0 } = clip;
  const hasAnchor = Boolean(anchorX || anchorY);
  return [
    `translate(${x}px,${y}px)`,
    hasAnchor && `translate(${anchorX}px,${anchorY}px)`,
    (tiltX || tiltY) && `perspective(${PERSPECTIVE}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
    `rotate(${rotation}deg)`,
    `scale(${scale * valueAt(clip, "scaleX", time)},${scale * valueAt(clip, "scaleY", time)})`,
    skew && `skewX(${skew}deg)`,
    hasAnchor && `translate(${-anchorX}px,${-anchorY}px)`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** How a clip is moved on screen, together with the groups that it is drawn in. */
export function matrixOnScreen(wrapper: HTMLElement | null | undefined): DOMMatrix {
  let matrix = new DOMMatrix();
  for (let element = wrapper; element?.dataset.clip; element = element.parentElement) {
    matrix = new DOMMatrix(element.style.transform).multiply(matrix);
  }
  return matrix;
}

/** The movement of the clips that a clip follows, outermost first. Ends with a space, or is empty. */
export function parentTransform(
  { clips }: Pick<ProjectData, "clips">,
  clip: Clip,
  projectTime: number,
): string {
  let transform = "";
  let parent = clips.find(({ id }) => id === clip.parent);
  for (let depth = 0; parent && depth < MAX_PARENTS; depth++) {
    const current = parent;
    /* It holds still before its start and after its end. */
    const time = clamp(projectTime - current.start, 0, current.dur);
    transform = `${clipTransform(current, time, placementAt(current, time))} ${transform}`;
    parent = clips.find(({ id }) => id === current.parent);
  }
  return transform;
}
