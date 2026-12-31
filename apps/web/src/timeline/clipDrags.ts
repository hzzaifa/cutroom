/** Moving and trimming clips on the timeline. */
import type { ClipMove, ClipPatch } from "@cutroom/contracts/operations";
import type { Clip } from "@cutroom/contracts/project";
import { startDrag } from "../editor/drag.ts";
import { applyOperations } from "../editor/project.ts";
import { selectClips, toggleClip } from "../editor/selection.ts";
import {
  clipEnd,
  editor,
  findAsset,
  findTrack,
  frameLength,
  selectedClips,
} from "../editor/state.ts";
import { toast } from "../lib/toast.ts";
import { clipElement, placeClipElement } from "./clipElement.ts";
import { highlightRow, rowAt, topOfRows } from "./rows.ts";
import { requireClip, showSnapLine, snapTime, toPixels, toSeconds } from "./scale.ts";

const MAX_TIME = 1e5;
/** A clip follows the pointer to another track only after this much, in pixels. */
const TRACK_THRESHOLD = 12;

export function startClipDrag(event: PointerEvent, id: string): void {
  if (event.button) return;
  event.stopPropagation();
  const clip = requireClip(id);
  if (findTrack(clip.track)?.locked) {
    toast("This track is locked.");
    return;
  }
  if (event.shiftKey || event.metaKey) {
    toggleClip(id);
    return;
  }
  if (!editor.selection.has(id)) selectClips([id]);
  const { classList } = event.target as Element;
  if (classList.contains("edge")) startTrim(event, clip, classList.contains("start"));
  else startMove(event, clip);
}

let previewFrame = 0;

/** Shows the frame being trimmed to, without moving the playhead. */
function previewTime(time: number): void {
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(() => {
    if (!editor.isPlaying) void editor.player.seek(time);
  });
}

/** How far a clip's edges can go: to its neighbours, and no further than its file. */
function findTrimLimits(clip: Clip): { min: number; max: number } {
  const { start, in: skipped = 0, speed = 1 } = clip;
  const neighbours = editor.project.clips.filter(
    (other) => other !== clip && other.track === clip.track,
  );
  const before = neighbours.filter((other) => other.start < start).map(clipEnd);
  const after = neighbours.filter((other) => other.start > start).map((other) => other.start);
  const fileLength = findAsset(clip.asset)?.dur;
  const hasEnd = clip.type !== "image" && fileLength !== undefined;
  return {
    min: Math.max(0, ...before, hasEnd ? start - skipped / speed : 0),
    max: Math.min(MAX_TIME, ...after, hasEnd ? start + (fileLength - skipped) / speed : MAX_TIME),
  };
}

const PLAYS_SOURCE = new Set<Clip["type"]>(["scene", "film", "video", "audio"]);

function startTrim(start: PointerEvent, clip: Clip, isStart: boolean): void {
  const { id, in: skipped = 0, speed = 1 } = clip;
  const element = clipElement(id);
  const limits = findTrimLimits(clip);
  const end = clipEnd(clip);
  let patch: ClipPatch = {};

  /* The start takes the source with it, so that the rest stays where it is. */
  const trimStart = (time: number): ClipPatch => ({
    start: time,
    dur: end - time,
    ...(PLAYS_SOURCE.has(clip.type)
      ? { in: Math.max(0, skipped + (time - clip.start) * speed) }
      : {}),
  });

  startDrag(start, {
    move(dx) {
      const snap = snapTime((isStart ? clip.start : end) + toSeconds(dx), [id]);
      const time = isStart
        ? Math.min(end - frameLength(), Math.max(limits.min, snap.time))
        : Math.min(limits.max, Math.max(clip.start + frameLength(), snap.time));
      patch = isStart ? trimStart(time) : { dur: time - clip.start };
      showSnapLine(time === snap.time ? snap.at : undefined);
      previewTime(isStart ? time : time - frameLength());
      if (element) {
        placeClipElement(element, {
          start: patch.start ?? clip.start,
          dur: patch.dur ?? clip.dur,
        });
      }
    },
    async end(moved, event) {
      showSnapLine();
      if (!moved) return;
      const ripple = event.altKey && !isStart;
      await applyOperations([{ op: "updateClip", id, patch, ripple }], { label: "Trim" });
    },
  });
}

/** Where a drag would put the clip: on a track, on a new one in front, or where it was. */
type Destination = { kind: "same" } | { kind: "track"; id: string } | { kind: "new" };

function startMove(start: PointerEvent, clip: Clip): void {
  const clips = selectedClips();
  const isSingle = clips.length === 1;
  const ids = clips.map(({ id }) => id);
  const origin = Math.min(...clips.map((moving) => moving.start));
  const edges = clips.flatMap((moving) => [moving.start - origin, clipEnd(moving) - origin]);
  let shift = 0;
  let destination: Destination = { kind: "same" };

  startDrag(start, {
    move(dx, dy, event) {
      const snap = snapTime(Math.max(0, origin + toSeconds(dx)), ids, edges);
      shift = Math.max(0, snap.time) - origin;
      showSnapLine(snap.at);
      if (isSingle) destination = findDestination(clip, event);
      const isOtherTrack = destination.kind === "track" && destination.id !== clip.track;
      highlightRow(isOtherTrack ? rowAt(event) : null);
      const offsetY = isSingle && Math.abs(dy) > TRACK_THRESHOLD ? dy : 0;
      for (const id of ids) {
        const element = clipElement(id);
        if (!element) continue;
        element.classList.add("ghost");
        element.style.transform = `translate(${toPixels(shift)}px, ${offsetY}px)`;
      }
    },
    async end(moved) {
      showSnapLine();
      highlightRow(null);
      for (const id of ids) {
        const element = clipElement(id);
        if (!element) continue;
        element.classList.remove("ghost");
        element.style.transform = "";
      }
      if (moved) await moveClips(clips, shift, destination);
      else if (clips.length > 1) selectClips([clip.id]);
    },
  });
}

function findDestination(clip: Clip, event: PointerEvent): Destination {
  if (clip.type !== "audio" && event.clientY < topOfRows()) return { kind: "new" };
  const id = rowAt(event)?.dataset.track;
  const isSameKind = findTrack(id)?.kind === (clip.type === "audio" ? "audio" : "visual");
  return id && isSameKind ? { kind: "track", id } : { kind: "same" };
}

async function moveClips(clips: Clip[], shift: number, destination: Destination): Promise<void> {
  /* A new track and the move onto it are one undo step. */
  const options = { label: "Move", key: `move-${Date.now()}` };
  let track = destination.kind === "track" ? destination.id : undefined;
  if (destination.kind === "new") {
    const number = editor.project.tracks.filter(({ kind }) => kind === "visual").length + 1;
    const [added] = await applyOperations(
      [{ op: "addTrack", kind: "visual", index: 0, name: `Layer ${number}` }],
      options,
    );
    track = added.id;
  }
  const moves = clips.map(({ id, start }): ClipMove => ({ id, start: start + shift, track }));
  for (const clip of clips) {
    const element = clipElement(clip.id);
    if (element) placeClipElement(element, { start: clip.start + shift, dur: clip.dur });
  }
  await applyOperations([{ op: "moveClips", moves }], options);
}
