import type { Clip } from "@cutroom/contracts/project";
import { deleteSelection, duplicateSelection, run, splitAt } from "../editor/actions.ts";
import { openNoteForm } from "../editor/noteForm.ts";
import { applyOperations } from "../editor/project.ts";
import { selectClips, selectInScene } from "../editor/selection.ts";
import { clipEnd, editor, findTrack, hasSound, selectedClips } from "../editor/state.ts";
import { openMenuAt, pointAsAnchor, type MenuEntry } from "../lib/popover.ts";
import { lockItem } from "./trackMenu.ts";

interface ClipMenuOptions {
  /** Where to split. */
  time: number;
  /** What only makes sense in the place that was clicked. Left out for several clips. */
  first: MenuEntry[];
}

/** What can be done to a clip, and to the others when it is one of several selected. */
export function openClipMenu(event: MouseEvent, clip: Clip, options: ClipMenuOptions): void {
  const { time, first } = options;
  const track = findTrack(clip.track);
  if (track?.locked) {
    openMenuAt(event, [lockItem(track)]);
    return;
  }
  if (!editor.selection.has(clip.id)) selectClips([clip.id]);
  /* "Delete" is about the clip here, not about a layer in it. */
  if (editor.layer) selectInScene(clip.id);

  const clips = selectedClips();
  const canSplit = clip.type !== "group" && time > clip.start && time < clipEnd(clip);
  openMenuAt(event, [
    ...(clips.length === 1 ? first : []),
    "line",
    canSplit && ["Split", run(() => splitAt(time)), "S"],
    ["Duplicate", run(duplicateSelection), "⌘D"],
    muteItem(clips),
    ["Add note", () => openNoteForm(pointAsAnchor(event)), "N"],
    "line",
    ["Delete", run(deleteSelection), "⌫"],
    ["Delete and close gap", run(() => deleteSelection({ ripple: true })), "⇧⌫"],
  ]);
}

function muteItem(clips: Clip[]): MenuEntry {
  const audible = clips.filter(hasSound);
  if (!audible.length) return false;
  const label = audible.some(({ muted }) => !muted) ? "Mute" : "Unmute";
  const muted = label === "Mute" ? true : null;
  const operations = audible.map(({ id }) => ({
    op: "updateClip" as const,
    id,
    patch: { muted },
  }));
  return [label, run(() => applyOperations(operations, { label }))];
}
