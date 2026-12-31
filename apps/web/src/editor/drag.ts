import { beginDrag, endDrag } from "./project.ts";

/** Smaller movements are clicks, in pixels. */
const THRESHOLD = 3;

/** A press that opens a menu: the right button, or Ctrl and a click. */
export const isMenuPress = ({ button, ctrlKey }: MouseEvent): boolean => button !== 0 || ctrlKey;

export interface DragHandlers {
  move(dx: number, dy: number, event: PointerEvent): void;
  /** `moved` is false for a click. */
  end?(moved: boolean, event: PointerEvent): Promise<unknown> | unknown;
}

/** Follows the pointer until it is let go. Changes from elsewhere wait until then. */
export function startDrag(start: PointerEvent, { move, end }: DragHandlers): void {
  start.preventDefault();
  beginDrag();
  let moved = false;

  const onMove = (event: PointerEvent) => {
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    if (!moved && Math.hypot(dx, dy) < THRESHOLD) return;
    moved = true;
    move(dx, dy, event);
  };
  const onEnd = async (event: PointerEvent) => {
    removeEventListener("pointermove", onMove);
    removeEventListener("pointerup", onEnd);
    removeEventListener("pointercancel", onEnd);
    try {
      await end?.(moved, event);
    } catch {
      /* A failed change has already been shown. */
    } finally {
      endDrag();
    }
  };
  addEventListener("pointermove", onMove);
  addEventListener("pointerup", onEnd);
  addEventListener("pointercancel", onEnd);
}
