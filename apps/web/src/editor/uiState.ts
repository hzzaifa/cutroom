import { editor } from "./state.ts";

const DELAY = 120;

let timer: number | undefined;

/** Tells the server what the person looks at, so that an agent knows what "this" means. */
export function reportUiState(): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const { api, time, selection, openScene, layer } = editor;
    const selectedLayer = layer && openScene ? { clip: openScene, ...layer } : null;
    api
      .reportUiState({ playhead: time, selection: [...selection], layer: selectedLayer })
      .catch(() => {});
  }, DELAY);
}
