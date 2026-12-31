import { clipEnd, editor, findClip, snapToFrame } from "../editor/state.ts";
import { query } from "../lib/dom.ts";

/** The width of the track names, in pixels. Also in timeline.css. */
export const HEADER_WIDTH = 132;

export const MIN_ZOOM = 6;
export const MAX_ZOOM = 600;

/** How close something has to be to snap, in pixels. */
const SNAP_DISTANCE = 8;

export const scrollElement = (): HTMLElement => query(".timeline-scroll");
export const innerElement = (): HTMLElement => query(".timeline-inner");

export const toPixels = (seconds: number): number => seconds * editor.pixelsPerSecond;
export const toSeconds = (pixels: number): number => pixels / editor.pixelsPerSecond;

/** The part of the timeline that is on screen, without the track names. */
export const visibleWidth = (): number => scrollElement().clientWidth - HEADER_WIDTH;

export const timeAtPointer = ({ clientX }: MouseEvent): number =>
  toSeconds(clientX - innerElement().getBoundingClientRect().left - HEADER_WIDTH);

export interface Snap {
  time: number;
  /** The edge, mark or playhead it caught on. */
  at?: number;
}

/**
 * Moves a time to the nearest edge, mark or playhead within reach. `offsets` are the edges of what
 * is being moved, relative to that time: any of them can catch.
 */
export function snapTime(time: number, ignoredClips: string[] = [], offsets = [0]): Snap {
  if (!editor.isSnapping) return { time: snapToFrame(time) };
  const edges = editor.project.clips
    .filter(({ id }) => !ignoredClips.includes(id))
    .flatMap((clip) => [clip.start, clipEnd(clip)]);
  const targets = [0, editor.time, ...editor.project.markers.map(({ t }) => t), ...edges];

  let nearest = toSeconds(SNAP_DISTANCE);
  let snap: Snap = { time: snapToFrame(time) };
  for (const offset of offsets) {
    for (const at of targets) {
      const distance = Math.abs(time + offset - at);
      if (distance >= nearest) continue;
      nearest = distance;
      snap = { time: at - offset, at };
    }
  }
  return snap;
}

/** Shows the line that a drag snapped to, or hides it. */
export function showSnapLine(at?: number): void {
  const line = query(".snap-line");
  line.hidden = at === undefined;
  if (at !== undefined) line.style.left = `${HEADER_WIDTH + toPixels(at)}px`;
}

export const requireClip = (id: string) => {
  const clip = findClip(id);
  if (!clip) throw new Error(`No clip ${id}`);
  return clip;
};
