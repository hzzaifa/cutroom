/** The rows of the timeline, as places to drop something. */
import { query } from "../lib/dom.ts";

const ROW_SELECTOR = "[data-track]";

export const rowsElement = (): HTMLElement => query(".timeline-rows");

/** The track under the pointer. */
export const rowAt = ({ clientX, clientY }: MouseEvent): HTMLElement | null => {
  for (const element of document.elementsFromPoint(clientX, clientY)) {
    if (element instanceof HTMLElement && element.matches(ROW_SELECTOR)) return element;
  }
  return null;
};

export const topOfRows = (): number =>
  rowsElement().querySelector(ROW_SELECTOR)?.getBoundingClientRect().top ?? 0;

/** Shows where something would land. */
export function highlightRow(row: HTMLElement | null): void {
  for (const other of rowsElement().querySelectorAll(".drop")) other.classList.remove("drop");
  row?.classList.add("drop");
}
