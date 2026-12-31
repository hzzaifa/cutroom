import type { Clip } from "@cutroom/contracts/project";
import { applyOperations } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import type { LayerHit } from "./hitTest.ts";
import { drawOverlay } from "./overlay.ts";
import { viewOf } from "./viewport.ts";

let finishTyping: (() => void) | null = null;

/** Ends typing on the canvas, keeping what was typed. Returns false when nobody was typing. */
export function stopTyping(): boolean {
  if (!finishTyping) return false;
  finishTyping();
  return true;
}

export function retypeClip(clip: Clip): void {
  const element = viewOf(clip)?.textElement;
  if (!element) return;
  /* Words that appear one by one are in pieces. */
  element.textContent = clip.text ?? "";
  typeInto(element, {
    save: (text) =>
      applyOperations([{ op: "updateClip", id: clip.id, patch: { text } }], { label: "Text" }),
    cancel() {
      editor.player.discard(clip.id);
      void editor.player.seek(editor.time);
    },
  });
}

/** Elements that hold others, or no words, can't be typed into. */
export function retypeLayer(clip: Clip, { element, n }: LayerHit): void {
  const HTMLElementInScene = element.ownerDocument.defaultView?.HTMLElement;
  if (!HTMLElementInScene || !(element instanceof HTMLElementInScene)) return;
  const holdsOnlyText = [...element.children].every(({ tagName }) => tagName === "BR");
  if (!holdsOnlyText || !element.innerText.trim()) return;
  const before = element.innerText;
  typeInto(element, {
    save: (text) =>
      applyOperations([{ op: "editLayer", clip: clip.id, n, text }], { label: "Text" }),
    cancel() {
      element.innerText = before;
    },
  });
}

interface TypingHandlers {
  save(text: string): Promise<unknown>;
  cancel(): void;
}

/** Makes an element editable in place, with its words selected. */
function typeInto(element: HTMLElement, { save, cancel }: TypingHandlers): void {
  const { ownerDocument } = element;
  const page = ownerDocument.defaultView;
  const before = element.innerText;
  const listeners = new AbortController();

  const finish = (isCancelled: boolean) => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    finishTyping = null;
    element.contentEditable = "false";
    element.style.outline = "";
    const text = element.innerText.replace(/\n$/, "");
    element.blur();
    window.focus();
    if (isCancelled || !text.trim() || text === before) cancel();
    else save(text).catch(() => {});
    drawOverlay();
  };

  element.contentEditable = "plaintext-only";
  /* The selection box already shows what is being typed into. */
  element.style.outline = "none";
  if (ownerDocument !== document) page?.focus();
  element.focus();
  const range = ownerDocument.createRange();
  range.selectNodeContents(element);
  const selection = page?.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);

  const { signal } = listeners;
  element.addEventListener("input", drawOverlay, { signal });
  element.addEventListener("blur", () => finish(false), { signal });
  element.addEventListener(
    "keydown",
    (event) => {
      event.stopPropagation();
      if (event.key === "Escape") finish(true);
      if (event.key !== "Enter" || event.shiftKey) return;
      event.preventDefault();
      finish(false);
    },
    { signal },
  );
  finishTyping = () => finish(false);
  drawOverlay();
}
