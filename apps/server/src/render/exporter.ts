import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ExportBody } from "@cutroom/contracts/api";
import type { ClipProblem, ExportFormat, ExportJob } from "@cutroom/contracts/events";
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import type { Browser, LaunchBrowser } from "../browser/browser.ts";
import { extractPlates, mediaFile, type VideoPlates } from "../media/derivedMedia.ts";
import { findAsset, viewProject, type SceneSources } from "../projects/openProject.ts";
import type { ProjectStore } from "../projects/projectStore.ts";
import { createId } from "../projects/values.ts";
import { buildAudioMix, type TimeRange } from "./audioMix.ts";
import { encodeGif, encodeMp4 } from "./encode.ts";
import { RemoteRenderer, type GetProjectUrl } from "./rendererPage.ts";

const FORMATS = new Set<ExportFormat>(["mp4", "gif", "png"]);
const MAX_BROWSERS = 6;
/** Frames a browser takes at a time, so that slow scenes don't hold up the rest. */
const RUN_LENGTH = 12;
/** Progress goes out at most this often, in milliseconds. */
const PROGRESS_INTERVAL = 150;
const MAX_PROBLEMS = 10;

/** The project as it was when the export began. Edits made since then don't get in. */
export interface ExportSnapshot {
  slug: string;
  dir: string;
  data: ProjectData;
  scenes: SceneSources;
  /** The frames of each video clip, by clip id. */
  plates: Map<string, VideoPlates>;
}

type RunningJob = ExportJob &
  Required<Pick<ExportJob, "id" | "slug" | "format" | "file" | "done" | "total">>;

interface Export {
  job: RunningJob;
  snapshot: ExportSnapshot;
  range: TimeRange;
  scale: number;
  isCancelled: boolean;
  /** Settles when the export ends, however it ends. */
  finished: Promise<void>;
}

/** Writes finished files, using several browsers at once. */
export class Exporter {
  private readonly store: ProjectStore;
  private readonly launch: LaunchBrowser;
  private readonly getUrl: GetProjectUrl;
  private readonly exports = new Map<string, Export>();

  constructor(store: ProjectStore, launch: LaunchBrowser, getUrl: GetProjectUrl) {
    this.store = store;
    this.launch = launch;
    this.getUrl = getUrl;
  }

  start(slug: string, options: ExportBody = {}): ExportJob {
    const { format = "mp4", scale = 1 } = options;
    if (!FORMATS.has(format)) throw new Error("format must be mp4, gif or png");
    const { dir, data: liveData, scenes } = this.store.get(slug);
    const data = structuredClone(liveData);
    if (!data.clips.length) throw new Error("The timeline is empty.");
    const from = Math.max(0, options.from || 0);
    const to = Math.min(data.duration, options.to || data.duration);
    if (!(to > from)) throw new Error("The range is empty.");

    const name = `${slug}-${timestamp()}.${format}`;
    const job: RunningJob = {
      id: createId("r"),
      slug,
      format,
      name,
      file: path.join(dir, "renders", name),
      state: "running",
      stage: "Starting",
      done: 0,
      total: format === "png" ? 1 : Math.max(1, Math.round((to - from) * data.fps)),
    };
    const running: Export = {
      job,
      snapshot: { slug, dir, data, scenes: { ...scenes }, plates: new Map() },
      range: { from, to },
      scale: Math.min(2, Math.max(0.1, scale)),
      isCancelled: false,
      finished: Promise.resolve(),
    };
    this.exports.set(job.id, running);
    running.finished = this.run(running);
    this.report(job);
    return job;
  }

  get isBusy(): boolean {
    return [...this.exports.values()].some(({ job }) => job.state === "running");
  }

  list(slug: string): ExportJob[] {
    return [...this.exports.values()].map(({ job }) => job).filter((job) => job.slug === slug);
  }

  /** Resolves with the export when it ends, or as it stands after `timeout` milliseconds. */
  async wait(id: string, timeout: number): Promise<ExportJob> {
    const running = this.exports.get(id);
    if (!running) throw new Error("No such render.");
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeout);
    });
    await Promise.race([running.finished, timedOut]);
    clearTimeout(timer);
    return running.job;
  }

  cancel(slug: string, id: string): void {
    const running = this.exports.get(id);
    if (running?.job.slug === slug) running.isCancelled = true;
  }

  /** Only while the export runs. */
  snapshot(slug: string, id: string | null): ExportSnapshot | undefined {
    const running = this.exports.get(id ?? "");
    return running?.job.state === "running" && running.job.slug === slug
      ? running.snapshot
      : undefined;
  }

  private async run(running: Export): Promise<void> {
    const { job } = running;
    const startedAt = Date.now();
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-r-"));
    try {
      await this.preparePlates(running, temporary);
      const frames = path.join(temporary, "frames");
      fs.mkdirSync(frames);
      await this.drawFrames(running, frames);
      this.setStage(job, "Encoding");
      await encode(running, frames);
      job.size = fs.statSync(job.file).size;
      job.state = "done";
      job.stage = "Done";
    } catch (error) {
      job.state = running.isCancelled ? "cancelled" : "failed";
      job.error = (error as Error).message;
      fs.rmSync(job.file, { force: true });
    }
    fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    job.took = (Date.now() - startedAt) / 1000;
    this.report(job);
  }

  private async preparePlates({ job, snapshot, range }: Export, temporary: string): Promise<void> {
    this.setStage(job, "Preparing video");
    const { data, plates } = snapshot;
    for (const clip of data.clips) {
      const isExported = clip.start < range.to && clip.start + clip.dur > range.from;
      const asset = findAsset(data, clip.asset);
      if (clip.type !== "video" || !isExported || !asset) continue;
      const dir = path.join(temporary, clip.id);
      plates.set(clip.id, await extractPlates(snapshot, asset, clip, data.fps, dir));
    }
  }

  private async drawFrames(running: Export, folder: string): Promise<void> {
    const { job, snapshot, range } = running;
    const { data } = snapshot;
    this.setStage(job, "Drawing frames");
    const isPng = job.format === "png";
    const scale = evenSize(data.width * running.scale) / data.width;
    const project = viewProject(snapshot);
    const problems = new Map<string, ClipProblem>();
    const browsers: Browser[] = [];
    let reportedAt = 0;
    let nextFrame = 0;

    const drawFrame = async (renderer: RemoteRenderer, frame: number) => {
      if (running.isCancelled) throw new Error("cancelled");
      await renderer.seek(Number((range.from + frame / data.fps).toFixed(5)));
      const image = await renderer.screenshot({
        format: isPng ? "png" : "jpeg",
        quality: 96,
        scale,
      });
      fs.writeFileSync(path.join(folder, frameName(frame, job.format)), image);
      job.done++;
      if (Date.now() - reportedAt > PROGRESS_INTERVAL) {
        reportedAt = Date.now();
        this.report(job);
      }
    };
    const work = async () => {
      const browser = await this.launch();
      browsers.push(browser);
      const renderer = await RemoteRenderer.open(browser, this.getUrl);
      await renderer.load(project, null, job.id);
      while (nextFrame < job.total) {
        const first = nextFrame;
        nextFrame = Math.min(job.total, first + RUN_LENGTH);
        for (let frame = first; frame < Math.min(job.total, first + RUN_LENGTH); frame++) {
          await drawFrame(renderer, frame);
        }
        for (const problem of await renderer.problems()) {
          problems.set(problem.clip + problem.message, problem);
        }
      }
    };

    const workers = Array.from({ length: countBrowsers(job.total) }, work);
    try {
      await Promise.all(workers);
    } finally {
      nextFrame = job.total;
      for (const browser of browsers) browser.close();
      /* One that was still starting when another failed closes when it is up. */
      void Promise.allSettled(workers).then(() => {
        for (const browser of browsers) browser.close();
      });
    }
    if (problems.size) job.problems = [...problems.values()].slice(0, MAX_PROBLEMS);
  }

  private setStage(job: ExportJob, stage: string): void {
    job.stage = stage;
    this.report(job);
  }

  private report(job: RunningJob | ExportJob): void {
    if (job.slug) this.store.emit(job.slug, { type: "render", job });
  }
}

async function encode({ job, snapshot, range, scale }: Export, folder: string): Promise<void> {
  if (job.format === "png") {
    fs.copyFileSync(path.join(folder, frameName(0, "png")), job.file);
    return;
  }
  const { data } = snapshot;
  const options = {
    frames: path.join(folder, "%06d.jpg"),
    fps: data.fps,
    width: evenSize(data.width * scale),
    height: evenSize(data.height * scale),
    output: job.file,
  };
  if (job.format === "gif") return encodeGif(options);

  const dur = job.total / data.fps;
  const fileOf = (clip: Clip) => {
    const asset = findAsset(data, clip.asset);
    if (!asset) throw new Error(`The media for "${clip.name}" is missing`);
    return mediaFile(snapshot, asset);
  };
  const audio = buildAudioMix(data, { from: range.from, to: range.from + dur }, fileOf);
  return encodeMp4({ ...options, dur, audio });
}

const evenSize = (pixels: number): number => 2 * Math.round(pixels / 2);

const frameName = (frame: number, format: ExportFormat): string =>
  `${String(frame).padStart(6, "0")}.${format === "png" ? "png" : "jpg"}`;

const countBrowsers = (frames: number): number =>
  Math.min(MAX_BROWSERS, Math.max(1, os.cpus().length >> 1), Math.ceil(frames / RUN_LENGTH));

/** Such as 20261230-154501. */
const timestamp = (): string =>
  new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
