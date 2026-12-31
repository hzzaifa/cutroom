import type { Track } from "@cutroom/contracts/project";
import { findTrack } from "../clipPlacement.ts";
import { createId } from "../values.ts";
import type { Handlers } from "./handler.ts";

export const trackHandlers: Handlers<"addTrack" | "updateTrack" | "deleteTrack"> = {
  addTrack({ project }, { kind = "visual", name, index = 0 }) {
    const isAudio = kind === "audio";
    const track: Track = {
      id: createId("t"),
      name: name || (isAudio ? "Audio" : "Layer"),
      kind: isAudio ? "audio" : "visual",
    };
    const { tracks } = project.data;
    tracks.splice(isAudio ? tracks.length : index, 0, track);
    return track;
  },

  updateTrack({ project }, { id, patch }) {
    const { tracks } = project.data;
    const track = findTrack(project.data, id);
    if (!track) throw new Error(`No track "${id}".`);
    const { index, name, muted, hidden, locked } = patch;
    if (name !== undefined) track.name = name;
    if (muted !== undefined) track.muted = muted;
    if (hidden !== undefined) track.hidden = hidden;
    if (locked !== undefined) track.locked = locked;
    if (index != null) {
      tracks.splice(tracks.indexOf(track), 1);
      tracks.splice(index, 0, track);
    }
    return track;
  },

  deleteTrack({ project: { data } }, { id }) {
    data.tracks = data.tracks.filter((track) => track.id !== id);
    data.clips = data.clips.filter((clip) => clip.track !== id);
  },
};
