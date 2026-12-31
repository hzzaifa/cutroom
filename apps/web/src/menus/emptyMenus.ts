/** Menus for places with nothing in them, and for the marks along the ruler. */
import type { Marker, Note, Track } from "@cutroom/contracts/project";
import { addClip, NEW_SHAPE, NEW_TEXT, run } from "../editor/actions.ts";
import { openNoteForm } from "../editor/noteForm.ts";
import { pause, seek } from "../editor/playback.ts";
import { applyOperations, beginDrag, change, endDrag } from "../editor/project.ts";
import { selectClips } from "../editor/selection.ts";
import { clipEnd, editor, SAME_TIME } from "../editor/state.ts";
import { editInPlace } from "../lib/editInPlace.ts";
import { openMenuAt, pointAsAnchor, type MenuEntry } from "../lib/popover.ts";
import { lockItem } from "./trackMenu.ts";

/** A place in the video: a moment, and where in the frame or on which track. */
interface Place {
  time: number;
  track?: Track;
  x?: number;
  y?: number;
}

export function openEmptyMenu(event: MouseEvent, { time, track, x, y }: Place): void {
  if (track?.locked) {
    openMenuAt(event, [lockItem(track)]);
    return;
  }
  const at = { start: time, track: track?.kind === "visual" ? track.id : undefined, x, y };
  openMenuAt(event, [
    ["Add text", run(() => addClip({ ...NEW_TEXT, ...at }))],
    ["Add shape", run(() => addClip({ ...NEW_SHAPE, ...at }))],
    ...momentItems(event, time),
    "line",
    track && closeGapItem(track, time),
  ]);
}

export const openRulerMenu = (event: MouseEvent, time: number): void =>
  openMenuAt(event, momentItems(event, time));

function momentItems(event: MouseEvent, time: number): MenuEntry[] {
  const { markers, duration } = editor.project;
  const marker = { t: time, label: `Marker ${markers.length + 1}` };
  const addNote = () => {
    pause();
    selectClips([]);
    seek(Math.min(time, duration));
    openNoteForm(pointAsAnchor(event));
  };
  return [
    ["Add note", addNote, "N"],
    ["Add marker", () => setMarkers([...markers, marker], "Add marker")],
  ];
}

function setMarkers(markers: Marker[], label: string): void {
  const sorted = markers.toSorted((a, b) => a.t - b.t);
  change({ op: "updateProject", patch: { markers: sorted } }, { label });
}

/** Moves what comes after a gap on this track to where the gap starts. */
function closeGapItem({ id }: Track, time: number): MenuEntry {
  const clips = editor.project.clips.filter(({ track }) => track === id);
  const after = clips.filter(({ start }) => start >= time);
  const end = Math.min(...after.map(({ start }) => start));
  const start = Math.max(0, ...clips.filter((clip) => clip.start < time).map(clipEnd));
  if (!after.length || end - start < SAME_TIME) return false;
  const moves = after.map((clip) => ({ id: clip.id, start: clip.start - (end - start) }));
  const label = "Close gap";
  return [label, run(() => applyOperations([{ op: "moveClips", moves }], { label }))];
}

export function openMarkerMenu(event: MouseEvent, marker: Marker, words: HTMLElement): void {
  const others = () => editor.project.markers.filter((other) => other !== marker);
  const rename = () => {
    /* An agent's change would draw over the field. */
    beginDrag();
    editInPlace(words, {
      value: marker.label,
      save: (label) => setMarkers([...others(), { ...marker, label }], "Rename marker"),
      done: endDrag,
    });
  };
  openMenuAt(event, [
    ["Rename", rename],
    ["Delete", () => setMarkers(others(), "Delete marker")],
  ]);
}

export function openNoteMenu(event: MouseEvent, { id, done }: Note): void {
  openMenuAt(event, [
    [done ? "Reopen" : "Done", () => change({ op: "updateNote", id, patch: { done: !done } })],
    ["Delete", () => change({ op: "deleteNote", id })],
  ]);
}
