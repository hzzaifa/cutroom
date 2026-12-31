import type { ExportFormat } from "@cutroom/contracts/events";
import { choice, listOf, number, optional, text } from "../schema.ts";
import { answerPicture, defineTool, projectField, resolveProject } from "../tool.ts";

const MAX_SCREENSHOT = 1600;
const MAX_SHEET_FRAMES = 30;
/** Agents give up on a call that takes a minute, so answer before, in milliseconds. */
const EXPORT_WAIT = 50_000;

const FORMATS: ExportFormat[] = ["mp4", "gif", "png"];

/** Moments spread evenly over a range, each in the middle of its part. */
export const spreadTimes = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count }, (_, index) => from + ((to - from) * (index + 0.5)) / count);

export const pictureTools = [
  defineTool({
    name: "screenshot",
    description: "One frame of the video, exactly as it will export.",
    fields: {
      project: projectField,
      t: optional(number("Seconds. Default: the person's playhead")),
      clips: optional(listOf(text("Clip id"), "Only these clip ids")),
      width: optional(number(`Longest side in pixels, default 900, up to ${MAX_SCREENSHOT}`)),
    },
    isReadOnly: true,
    async run(cutroom, { project, t = cutroom.editor.playhead, clips, width = 900 }) {
      const slug = resolveProject(cutroom, project);
      const size = Math.min(MAX_SCREENSHOT, width);
      return answerPicture(await cutroom.preview.still(slug, t, { size, only: clips }));
    },
  }),

  defineTool({
    name: "contact_sheet",
    description:
      "Many moments on one image, each with its time. The best way to judge motion and pacing.",
    fields: {
      project: projectField,
      from: optional(number("Seconds, default 0")),
      to: optional(number("Seconds, default the end")),
      count: optional(number(`How many, default 10, up to ${MAX_SHEET_FRAMES}`)),
      times: optional(listOf(number("Seconds"), "Exact times instead")),
      clips: optional(listOf(text("Clip id"), "Only these clip ids")),
    },
    isReadOnly: true,
    async run(cutroom, { project, from = 0, to = Infinity, count = 10, times = [], clips }) {
      const slug = resolveProject(cutroom, project);
      const { duration } = cutroom.store.get(slug).data;
      if (!duration) throw new Error("The timeline is empty.");
      const wanted = Math.min(MAX_SHEET_FRAMES, Math.max(1, Math.round(count)));
      const moments = times.length
        ? times.slice(0, MAX_SHEET_FRAMES)
        : spreadTimes(from, Math.min(to, duration), wanted);
      return answerPicture(await cutroom.preview.contactSheet(slug, moments, clips));
    },
  }),

  defineTool({
    name: "render",
    description:
      "Export the video. Waits up to 50 s; for longer exports it returns an id for get_render.",
    fields: {
      project: projectField,
      format: optional(choice("mp4 (default), gif, or png for one frame at `from`", FORMATS)),
      scale: optional(number("0.1 to 2, default 1. 0.5 is a quick draft.")),
      from: optional(number("Seconds")),
      to: optional(number("Seconds")),
    },
    run(cutroom, { project, ...options }) {
      const { id = "" } = cutroom.exporter.start(resolveProject(cutroom, project), options);
      return cutroom.exporter.wait(id, EXPORT_WAIT);
    },
  }),

  defineTool({
    name: "get_render",
    description: "How far an export is. Waits up to 50 s for it to finish.",
    fields: { id: text("Render id") },
    isReadOnly: true,
    run: (cutroom, { id }) => cutroom.exporter.wait(id, EXPORT_WAIT),
  }),
];
