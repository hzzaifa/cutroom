/** What buttons and keys do. */
import type { ClipInput } from "@cutroom/contracts/operations";
import type { Clip } from "@cutroom/contracts/project";
import { toast, toastError } from "../lib/toast.ts";
import { applyOperations } from "./project.ts";
import { selectClips, selectInScene } from "./selection.ts";
import { clipEnd, editor, findTrack, selectedClips } from "./state.ts";

export const NEW_TEXT: ClipInput = { type: "text", text: "Your words", dur: 2.5 };
export const NEW_SHAPE: ClipInput = {
  type: "shape",
  w: 400,
  h: 400,
  fill: "#ff6b3d",
  dur: 2.5,
};

const idsOf = (clips: Clip[]): string[] => clips.map(({ id }) => id);

export async function addClip(input: ClipInput): Promise<void> {
  const clip = { start: editor.time, ...input };
  const [added] = await applyOperations([{ op: "addClip", clip }], { label: "Add clip" });
  selectClips([added.id]);
}

export const splitAtPlayhead = (): Promise<void> => splitAt(editor.time);

/** Splits what is selected, or else the front clip at that time. */
export async function splitAt(time: number): Promise<void> {
  const { selection, project } = editor;
  const isAtTime = (clip: Clip) => time > clip.start && time < clipEnd(clip);
  const clips = selection.size
    ? selectedClips().filter(isAtTime)
    : project.clips.filter((clip) => isAtTime(clip) && !findTrack(clip.track)?.locked).slice(0, 1);
  if (!clips.length) {
    toast("Put the playhead inside a clip to split it.");
    return;
  }
  const operations = clips.map(({ id }) => ({ op: "splitClip" as const, id, t: time }));
  selectClips(idsOf(await applyOperations(operations, { label: "Split" })));
}

/** Deletes the selected layer, or else the selected clips. */
export async function deleteSelection({ ripple = false } = {}): Promise<void> {
  const { openScene, layer, selection } = editor;
  if (openScene && layer) {
    await applyOperations([{ op: "editLayer", clip: openScene, n: layer.n, remove: true }], {
      label: "Delete layer",
    });
    selectInScene(openScene);
    return;
  }
  if (!selection.size) return;
  await applyOperations([{ op: "deleteClips", ids: [...selection], ripple }], { label: "Delete" });
  selectClips([]);
}

export async function duplicateSelection(): Promise<void> {
  const operations = selectedClips().map(({ id }) => ({ op: "duplicateClip" as const, id }));
  if (!operations.length) return;
  selectClips(idsOf(await applyOperations(operations, { label: "Duplicate" })));
}

export function nextLayerName(): string {
  const layers = editor.project.tracks.filter(({ kind }) => kind === "visual");
  return `Layer ${layers.length + 1}`;
}

export function travel(direction: "undo" | "redo"): void {
  editor.api.travel(direction).catch(toastError);
}

/** Imports files one by one. With `start` they also go on the timeline, except fonts. */
export async function uploadFiles(files: Iterable<File>, start?: number): Promise<void> {
  for (const file of files) {
    toast(`Importing ${file.name}…`);
    try {
      const asset = await editor.api.upload(file);
      if (asset.kind === "font") {
        toast(`${asset.family} is ready to use as a font.`);
        continue;
      }
      if (start !== undefined) await addClip({ type: asset.kind, asset: asset.id, start });
      toast(`Imported ${asset.name}`);
    } catch (error) {
      toastError(error);
    }
  }
}

/** Runs an action that has already shown what went wrong, if it did. */
export const run = (action: () => Promise<unknown>) => (): void => {
  action().catch(() => {});
};
