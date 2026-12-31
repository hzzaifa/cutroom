import type { ExportFormat, ExportJob } from "@cutroom/contracts/events";
import { editor, frameLength } from "../editor/state.ts";
import { h, query } from "../lib/dom.ts";
import { isPopoverOpen, openPopover } from "../lib/popover.ts";
import { toast, toastError } from "../lib/toast.ts";

const MAX_JOBS = 6;

/** Remembered while the page is open. */
const choices: { format: ExportFormat; scale: number } = { format: "mp4", scale: 1 };

let jobs: ExportJob[] = [];
let jobList: HTMLElement | null = null;

export async function openExportPopover(anchor: Element): Promise<void> {
  const { width, height } = editor.project;
  jobList = h("div");
  openPopover(
    anchor,
    h("h2", {}, "Export"),
    segmentedControl<ExportFormat>(
      [
        ["mp4", "MP4"],
        ["gif", "GIF"],
        ["png", "This frame"],
      ],
      choices.format,
      (format) => {
        choices.format = format;
      },
    ),
    segmentedControl<number>(
      [
        [1, `Full, ${width} × ${height}`],
        [0.5, "Half, faster"],
      ],
      choices.scale,
      (scale) => {
        choices.scale = scale;
      },
    ),
    h("button", { class: "primary export-button", onclick: startExport }, "Export"),
    jobList,
  );
  jobs = await editor.api.exports();
  drawJobs();
}

/** News of an export, wherever it was started. */
export function receiveExportJob(job: ExportJob): void {
  const index = jobs.findIndex(({ id, name }) => id === job.id || name === job.name);
  if (index < 0) jobs.unshift(job);
  else jobs[index] = job;
  drawJobs();
  if (job.state === "running" || isPopoverOpen()) return;
  if (job.state === "done") toast(`Export finished: ${job.name}`);
  else if (job.state === "failed") toastError(`Export failed: ${job.error}`);
  else toast("Export cancelled");
}

function startExport(): void {
  const { time, project } = editor;
  const from =
    choices.format === "png" ? Math.min(time, project.duration - frameLength()) : undefined;
  editor.api.startExport({ ...choices, from }).catch(toastError);
}

function segmentedControl<Value>(
  options: [value: Value, label: string][],
  current: Value,
  choose: (value: Value) => void,
): HTMLElement {
  const buttons = options.map(([value, label]) => {
    const onclick = () => {
      choose(value);
      for (const other of buttons) other.classList.toggle("on", other === button);
    };
    const button = h("button", { class: value === current ? "on" : "", onclick }, label);
    return button;
  });
  return h("div", { class: "segments" }, buttons);
}

function drawJobs(): void {
  jobList?.replaceChildren(...jobs.slice(0, MAX_JOBS).map(jobRow));
}

function jobRow(job: ExportJob): HTMLElement {
  const isRunning = job.state === "running";
  const progress = (100 * (job.done ?? 0)) / (job.total || 1);
  return h(
    "div",
    { class: "job" },
    h(
      "div",
      { class: "job-line" },
      h("span", { title: job.name }, describeJob(job)),
      isRunning && cancelButton(job),
      job.state === "done" && fileLinks(job),
    ),
    isRunning && h("div", { class: "progress" }, h("i", { style: `width:${progress}%` })),
  );
}

function describeJob({ state, stage, done, total, error, name }: ExportJob): string {
  if (state === "failed") return `Failed: ${error}`;
  if (state === "cancelled") return "Cancelled";
  if (state === "done") return name;
  return stage === "Drawing frames" ? `${stage} ${done} of ${total}` : (stage ?? "");
}

const cancelButton = ({ id = "" }: ExportJob): HTMLElement =>
  h(
    "button",
    { class: "dim", onclick: () => void editor.api.cancelExport(id).catch(toastError) },
    "Cancel",
  );

function fileLinks({ name }: ExportJob): HTMLElement[] {
  const href = `/renders/${editor.project.slug}/${encodeURIComponent(name)}`;
  const reveal = () => void editor.api.revealExport(name).catch(toastError);
  return [
    h("a", { class: "dim", href, target: "_blank" }, "Open"),
    h("button", { class: "dim", onclick: reveal }, "Show in Finder"),
  ];
}

export const initExportButton = (): void => {
  query("#export").onclick = ({ currentTarget }) => {
    openExportPopover(currentTarget as Element).catch(toastError);
  };
};
