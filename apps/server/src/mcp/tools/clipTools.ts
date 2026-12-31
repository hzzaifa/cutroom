import type { ClipInput, ClipPatch, TrackPatch } from "@cutroom/contracts/operations";
import { findTrack } from "../../projects/clipPlacement.ts";
import { describeClip } from "../describe.ts";
import { anyObject, choice, flag, listOf, number, object, optional, text } from "../schema.ts";
import { defineTool, projectField, resolveProject } from "../tool.ts";

export const clipTools = [
  defineTool({
    name: "add_clips",
    description:
      "Put clips on the timeline: video, images, audio, text, shapes, scenes, groups, films. Without start a clip follows the last one on its track.",
    fields: {
      project: projectField,
      clips: listOf(
        anyObject<ClipInput>('{ type, start, dur, track, ... }. See get_guide("clips").'),
      ),
    },
    run(cutroom, { project, clips }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const operations = clips.map((clip) => ({ op: "addClip" as const, clip }));
      const added = store.commit(slug, operations, { by: "agent", label: "Add clips" });
      return added.map((clip) => describeClip(store.get(slug).data, clip));
    },
  }),

  defineTool({
    name: "update_clips",
    description:
      "Change clips: timing, speed, position, keyframes, colour, effects, masks, keys, groups, volume, props, style. Objects are merged, null removes a field.",
    fields: {
      project: projectField,
      updates: listOf(
        object({
          id: text("Clip id"),
          set: anyObject<ClipPatch>("Fields to change"),
          ripple: optional(flag("Also move everything after it when the length changes")),
        }),
      ),
    },
    run(cutroom, { project, updates }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const operations = updates.map(({ id, set, ripple }) => ({
        op: "updateClip" as const,
        id,
        patch: set,
        ripple,
      }));
      const updated = store.commit(slug, operations, { by: "agent", label: "Update clips" });
      return updated.map((clip) => describeClip(store.get(slug).data, clip));
    },
  }),

  defineTool({
    name: "split_clip",
    description: "Cut a clip in two at a time on the timeline.",
    fields: {
      project: projectField,
      id: text("Clip id"),
      at: number("Seconds on the timeline"),
    },
    run(cutroom, { project, id, at }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const [second] = store.commit(slug, [{ op: "splitClip", id, t: at }], {
        by: "agent",
        label: "Split",
      });
      return describeClip(store.get(slug).data, second);
    },
  }),

  defineTool({
    name: "duplicate_clip",
    description: "Copy a clip, optionally with changes such as other props.",
    fields: {
      project: projectField,
      id: text("Clip id"),
      start: optional(number("Seconds; default right after the original")),
      set: optional(anyObject<ClipPatch>("Fields to change on the copy")),
    },
    run(cutroom, { project, id, start, set }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const [copy] = store.commit(slug, [{ op: "duplicateClip", id, start, patch: set }], {
        by: "agent",
        label: "Duplicate",
      });
      return describeClip(store.get(slug).data, copy);
    },
  }),

  defineTool({
    name: "delete_clips",
    description:
      "Remove clips from the timeline. Scenes and media stay in the project, and undo brings clips back.",
    fields: {
      project: projectField,
      ids: listOf(text("Clip id")),
      ripple: optional(flag("Close the gap")),
    },
    run(cutroom, { project, ids, ripple }) {
      const slug = resolveProject(cutroom, project);
      const [deleted] = cutroom.store.commit(slug, [{ op: "deleteClips", ids, ripple }], {
        by: "agent",
        label: "Delete clips",
      });
      return { deleted };
    },
  }),

  defineTool({
    name: "update_track",
    description:
      "Rename, mute, hide or reorder a track, or add one when it doesn't exist. You can lock a track, but only the person can unlock one or change what is on it.",
    fields: {
      project: projectField,
      track: text("Track name"),
      kind: optional(choice("Only when adding", ["visual", "audio"])),
      set: optional(
        anyObject<TrackPatch>("{ name, muted, hidden, locked, index } (index 0 = in front)"),
      ),
    },
    run(cutroom, { project, track, kind, set = {} }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const options = { by: "agent", label: "Track" } as const;
      const [result] = findTrack(store.get(slug).data, track)
        ? store.commit(slug, [{ op: "updateTrack", id: track, patch: set }], options)
        : store.commit(slug, [{ op: "addTrack", kind, name: track }], options);
      return result;
    },
  }),
];
