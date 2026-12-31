import { h } from "./dom.ts";

interface EditOptions {
  value: string;
  save(typed: string): void;
  /** Runs when the field is gone, whether something was saved or not. */
  done?(): void;
}

/** Puts a field where some words are. Enter or a click elsewhere saves, Escape doesn't. */
export function editInPlace(words: HTMLElement, { value, save, done }: EditOptions): void {
  const input = h("input", {
    class: words.className,
    style: words.style.cssText,
    value,
    spellcheck: false,
    "aria-label": "Name",
  });
  const listeners = new AbortController();
  const finish = (isSaved: boolean) => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    input.replaceWith(words);
    const typed = input.value.trim();
    if (isSaved && typed && typed !== value) save(typed);
    done?.();
  };
  input.onblur = () => finish(true);
  input.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key === "Enter" || event.key === "Escape") finish(event.key === "Enter");
  };
  /* The field sits on things that can be dragged and opened. */
  input.onpointerdown = input.ondblclick = (event) => event.stopPropagation();
  /* A click elsewhere may redraw what the field is in, so it has to be gone before that. */
  addEventListener(
    "pointerdown",
    ({ target }) => {
      if (target !== input) finish(true);
    },
    { capture: true, signal: listeners.signal },
  );
  words.replaceWith(input);
  input.focus();
  input.select();
}
