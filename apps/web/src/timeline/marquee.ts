import { isMenuPress, startDrag } from "../editor/drag.ts";
import { seek } from "../editor/playback.ts";
import { selectClips } from "../editor/selection.ts";
import { editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import { clipElements } from "./clipElement.ts";
import { innerElement, timeAtPointer } from "./scale.ts";

/** Dragging over empty space selects the clips it touches. A click there moves the playhead. */
export function startMarquee(start: PointerEvent): void {
  const target = start.target as Element;
  if (isMenuPress(start) || !target.closest(".lane")) return;
  if (target.closest(".clip, .animation-bar")) return;
  const time = timeAtPointer(start);
  const kept = start.shiftKey ? [...editor.selection] : [];
  const box = h("div", { class: "marquee", hidden: true });
  let selection: string[] = [];
  innerElement().append(box);

  startDrag(start, {
    move(_dx, _dy, { clientX, clientY }) {
      const left = Math.min(start.clientX, clientX);
      const top = Math.min(start.clientY, clientY);
      const area = new DOMRect(
        left,
        top,
        Math.abs(clientX - start.clientX),
        Math.abs(clientY - start.clientY),
      );
      drawBox(box, area);
      const touched = clipElements()
        .filter(([, element]) => overlaps(area, element.getBoundingClientRect()))
        .map(([id]) => id);
      selection = [...new Set([...kept, ...touched])];
      for (const [id, element] of clipElements()) {
        element.classList.toggle("selected", selection.includes(id));
      }
    },
    end(moved) {
      box.remove();
      selectClips(selection);
      if (!moved) seek(Math.min(time, editor.project.duration));
    },
  });
}

function drawBox(box: HTMLElement, area: DOMRect): void {
  const inner = innerElement().getBoundingClientRect();
  box.hidden = false;
  box.style.left = `${area.left - inner.left}px`;
  box.style.top = `${area.top - inner.top}px`;
  box.style.width = `${area.width}px`;
  box.style.height = `${area.height}px`;
}

const overlaps = (a: DOMRect, b: DOMRect): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
