import type { Track } from "@cutroom/contracts/project";
import { nextLayerName } from "../editor/actions.ts";
import { change } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { openMenuAt, type MenuEntry } from "../lib/popover.ts";

export const lockItem = ({ id, locked = false }: Track): MenuEntry => [
  locked ? "Unlock track" : "Lock track",
  () => change({ op: "updateTrack", id, patch: { locked: !locked } }),
];

export function openTrackMenu(event: MouseEvent, track: Track, rename: () => void): void {
  const { id, kind, locked, muted = false, hidden = false } = track;
  const { tracks } = editor.project;
  const isAudio = kind === "audio";
  const above = { index: tracks.findIndex((other) => other.id === id), name: nextLayerName() };
  openMenuAt(event, [
    ["Rename", rename],
    !isAudio && ["Add track above", () => change({ op: "addTrack", kind: "visual", ...above })],
    "line",
    isAudio
      ? [
          muted ? "Unmute" : "Mute",
          () => change({ op: "updateTrack", id, patch: { muted: !muted } }),
        ]
      : [
          hidden ? "Show" : "Hide",
          () => change({ op: "updateTrack", id, patch: { hidden: !hidden } }),
        ],
    lockItem(track),
    "line",
    !locked && tracks.length > 1 && ["Delete track", () => change({ op: "deleteTrack", id })],
  ]);
}
