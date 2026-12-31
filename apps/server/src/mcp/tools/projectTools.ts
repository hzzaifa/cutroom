import { choice, flag, listOf, number, object, optional, text } from "../schema.ts";
import { describeClip, describeProject, editorUrl } from "../describe.ts";
import { GUIDE_TOPICS, readGuide } from "../guides.ts";
import { defineTool, projectField, resolveProject } from "../tool.ts";

export const projectTools = [
  defineTool({
    name: "get_guide",
    description: 'Read "start" before anything else, and "scenes" before your first write_scene.',
    fields: { topic: choice("Which guide", GUIDE_TOPICS) },
    isReadOnly: true,
    run: (_cutroom, { topic }) => readGuide(topic),
  }),

  defineTool({
    name: "list_projects",
    description: "All projects, newest first.",
    fields: {},
    isReadOnly: true,
    run: ({ store, editor }) =>
      store.list().map((project) => ({
        ...project,
        changed: new Date(project.changed).toISOString(),
        openInEditor: project.slug === editor.slug,
      })),
  }),

  defineTool({
    name: "create_project",
    description:
      "Start a new video. Returns the address of the editor: give it to the person so they can watch.",
    fields: {
      name: text("Title"),
      width: optional(number("Pixels, default 1080")),
      height: optional(number("Pixels, default 1920")),
      fps: optional(number("Default 30")),
      background: optional(text("CSS colour behind everything, default #000000")),
    },
    run(cutroom, options) {
      const { slug } = cutroom.store.create(options);
      cutroom.editor.slug = slug;
      cutroom.store.emit("*", { type: "projects", open: slug });
      return describeProject(cutroom, slug);
    },
  }),

  defineTool({
    name: "get_project",
    description:
      "The whole timeline: size, tracks, clips, scenes with their props, media, markers. Call it first, and again before big changes, because the person edits too.",
    fields: { project: projectField },
    isReadOnly: true,
    run: (cutroom, { project }) => describeProject(cutroom, resolveProject(cutroom, project)),
  }),

  defineTool({
    name: "update_project",
    description:
      "Change name, size, fps, background or the timeline markers (markers replace the old ones).",
    fields: {
      project: projectField,
      name: optional(text("Title")),
      width: optional(number("Pixels")),
      height: optional(number("Pixels")),
      fps: optional(number("Frames per second")),
      background: optional(text("CSS colour")),
      markers: optional(
        listOf(
          object({ t: number("Seconds"), label: optional(text("Name")) }),
          "Named moments: beats, drops, cuts. A scene reads them with scene.cue(name).",
        ),
      ),
    },
    run(cutroom, { project, markers, ...settings }) {
      const patch = {
        ...settings,
        markers: markers?.map(({ t, label = "" }) => ({ t, label })),
      };
      cutroom.store.commit(resolveProject(cutroom, project), [{ op: "updateProject", patch }], {
        by: "agent",
        label: "Project settings",
      });
      return { ok: true };
    },
  }),

  defineTool({
    name: "get_selection",
    description:
      'Where the person\'s playhead is and what they have selected, down to the layer inside a scene. Use it when they say "this".',
    fields: {},
    isReadOnly: true,
    run(cutroom) {
      const slug = resolveProject(cutroom);
      const { data } = cutroom.store.get(slug);
      const { playhead, selection, layer } = cutroom.editor;
      const clips = data.clips
        .filter(({ id }) => selection.includes(id))
        .map((clip) => describeClip(data, clip));
      return { project: slug, playhead, clips, layer };
    },
  }),

  defineTool({
    name: "show",
    description:
      "Move the person's playhead and selection, so they see what you are talking about.",
    fields: {
      project: projectField,
      t: optional(number("Seconds")),
      clips: optional(listOf(text("Clip id"))),
      play: optional(flag("Start playing")),
    },
    run(cutroom, { project, t, clips, play }) {
      const slug = resolveProject(cutroom, project);
      cutroom.store.emit(slug, { type: "show", t, clips, play });
      return { ok: true, url: editorUrl(cutroom, slug) };
    },
  }),

  defineTool({
    name: "get_notes",
    description: "Requests the person pinned to moments on the timeline.",
    fields: { project: projectField, all: optional(flag("Include finished ones")) },
    isReadOnly: true,
    run(cutroom, { project, all }) {
      const { notes, clips } = cutroom.store.get(resolveProject(cutroom, project)).data;
      return notes
        .filter(({ done }) => all || !done)
        .map((note) => ({ ...note, clipName: clips.find(({ id }) => id === note.clip)?.name }));
    },
  }),

  defineTool({
    name: "resolve_note",
    description: "Mark a note as done, with a line on what you changed.",
    fields: { project: projectField, id: text("Note id"), reply: text("What you did") },
    run(cutroom, { project, id, reply }) {
      cutroom.store.commit(
        resolveProject(cutroom, project),
        [{ op: "updateNote", id, patch: { done: true, reply } }],
        { by: "agent", label: "Note done" },
      );
      return { ok: true };
    },
  }),

  defineTool({
    name: "undo",
    description: "Undo the last change. Check first that it was yours: the history is shared.",
    fields: { project: projectField },
    run: (cutroom, { project }) => ({
      undone: cutroom.store.travel(resolveProject(cutroom, project), "undo", "agent"),
    }),
  }),

  defineTool({
    name: "redo",
    description: "Redo what was undone.",
    fields: { project: projectField },
    run: (cutroom, { project }) => ({
      redone: cutroom.store.travel(resolveProject(cutroom, project), "redo", "agent"),
    }),
  }),
];
