import { emit } from "./events.ts";
import { editor, type LayerSelection } from "./state.ts";
import { reportUiState } from "./uiState.ts";

export function selectClips(ids: Iterable<string>): void {
  setSelection(ids, null, null);
}

/** Goes inside a scene clip, and selects one of its layers or none. */
export function selectInScene(clip: string, layer: LayerSelection | null = null): void {
  setSelection([clip], clip, layer);
}

/** Adds a clip to the selection, or takes it out. */
export function toggleClip(id: string): void {
  const selection = new Set(editor.selection);
  if (!selection.delete(id)) selection.add(id);
  selectClips(selection);
}

/** From a layer to its scene, to its clip, to nothing. */
export function stepOut(): void {
  const { openScene, layer } = editor;
  if (openScene && layer) selectInScene(openScene);
  else selectClips(openScene ? [openScene] : []);
}

function setSelection(
  ids: Iterable<string>,
  openScene: string | null,
  layer: LayerSelection | null,
): void {
  editor.selection = new Set(ids);
  editor.openScene = openScene;
  editor.layer = layer;
  emit("select");
  reportUiState();
}
