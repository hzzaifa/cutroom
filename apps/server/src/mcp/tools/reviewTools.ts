import type { Note } from "@cutroom/contracts/project";
import type { Cutroom } from "../../cutroom.ts";
import { listVersions } from "../../projects/versions.ts";
import {
  checkLoudness,
  checkTexts,
  checkTimeline,
  chooseSampleTimes,
} from "../../render/checkFilm.ts";
import { measureLoudness } from "../../render/loudness.ts";
import { text } from "../schema.ts";
import { defineTool, formatProblems, projectField, resolveProject } from "../tool.ts";

/** Agents give up on a call that takes a minute, in milliseconds. */
const NOTE_WAIT = 50_000;

const openNotes = ({ store }: Cutroom, slug: string): Note[] =>
  store.get(slug).data.notes.filter(({ done }) => !done);

/** Resolves as soon as there is a note, or with none when nobody writes one. */
function waitForNotes(cutroom: Cutroom, slug: string): Promise<Note[]> {
  const notes = openNotes(cutroom, slug);
  if (notes.length) return Promise.resolve(notes);
  return new Promise((resolve) => {
    const finish = (found: Note[]) => {
      clearTimeout(timer);
      stop();
      resolve(found);
    };
    const timer = setTimeout(finish, NOTE_WAIT, []);
    const stop = cutroom.store.subscribe((target, event) => {
      if (target !== slug) return;
      if (event.type === "removed") finish([]);
      if (event.type !== "change") return;
      const found = openNotes(cutroom, slug);
      if (found.length) finish(found);
    });
  });
}

export const reviewTools = [
  defineTool({
    name: "check",
    description:
      "Looks through the whole film for mistakes: empty moments, text that is cut off, too small or too brief, scenes with errors, media that runs out, sound that is too loud. Call it before you say you are done.",
    fields: { project: projectField },
    isReadOnly: true,
    async run(cutroom, { project }) {
      const slug = resolveProject(cutroom, project);
      const { data, dir } = cutroom.store.get(slug);
      if (!data.duration) throw new Error("The timeline is empty.");
      const [picture, loudness] = await Promise.all([
        cutroom.preview.readTexts(slug, chooseSampleTimes(data)),
        measureLoudness(dir, data),
      ]);
      const texts = checkTexts(data, picture.samples);
      const problems = [
        ...checkTimeline(data),
        ...formatProblems(picture.problems),
        ...texts.problems,
      ];
      return {
        problems,
        hints: [...texts.hints, ...checkLoudness(loudness)],
        loudness,
        openNotes: openNotes(cutroom, slug).length,
        next: problems.length
          ? "Fix the problems, then check again."
          : "Nothing is broken. Whether it is good only shows in contact_sheet.",
      };
    },
  }),

  defineTool({
    name: "wait_for_note",
    description:
      "Wait up to 50 s for the person to pin a request to the timeline. Returns the open notes, at once when there are some. While you work together, call it again after an empty answer.",
    fields: { project: projectField },
    isReadOnly: true,
    run: (cutroom, { project }) => waitForNotes(cutroom, resolveProject(cutroom, project)),
  }),

  defineTool({
    name: "save_version",
    description:
      "Keep the film as it is now under a name. Do it before you try something big, and when the person likes it.",
    fields: { project: projectField, name: text("What is special about it") },
    run: (cutroom, { project, name }) =>
      cutroom.store.saveVersion(resolveProject(cutroom, project), name),
  }),

  defineTool({
    name: "list_versions",
    description:
      "Saved versions, newest first. One is saved by itself each time an agent starts to work.",
    fields: { project: projectField },
    isReadOnly: true,
    run: (cutroom, { project }) =>
      listVersions(cutroom.store.get(resolveProject(cutroom, project))).map((version) => ({
        ...version,
        at: new Date(version.at).toISOString(),
      })),
  }),

  defineTool({
    name: "restore_version",
    description:
      "Go back to a saved version. Notes stay, and undo brings back what was there. Ask first when the person has changed something since.",
    fields: { project: projectField, version: text("Id or name") },
    run(cutroom, { project, version }) {
      const slug = resolveProject(cutroom, project);
      return { restored: cutroom.store.restoreVersion(slug, version, "agent").name };
    },
  }),
];
