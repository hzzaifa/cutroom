import fs from "node:fs";
import path from "node:path";
import type { ClipProblem } from "@cutroom/contracts/events";
import type { Asset, Clip, ProjectView } from "@cutroom/contracts/project";
import type { DrawnLayer } from "@cutroom/contracts/runtime";
import { BrowserLostError, type Browser, type LaunchBrowser } from "../browser/browser.ts";
import type { FilmDetails } from "../media/importMedia.ts";
import { requireClip, viewProject } from "../projects/openProject.ts";
import type { ProjectStore } from "../projects/projectStore.ts";
import { hash } from "../projects/values.ts";
import type { TextSample } from "./checkFilm.ts";
import { drawContactSheet, layOutSheet, type SheetFrame } from "./contactSheet.ts";
import { createQueue, type Queue } from "./queue.ts";
import { RemoteRenderer, type GetProjectUrl } from "./rendererPage.ts";

export interface Picture {
  /** A JPEG. */
  image: Buffer;
  problems: ClipProblem[];
}

interface Lane {
  queue: Queue;
  renderer: Promise<RemoteRenderer> | undefined;
}

/** Thumbnails have a page of their own, so that they don't hold up an agent's screenshots. */
type LaneName = "main" | "thumbnails";

/** The longest side. Small ones are for the timeline, large ones for the start page. */
const THUMBNAIL_SIZES = { small: 120, large: 640 };

export type ThumbnailSize = keyof typeof THUMBNAIL_SIZES;

/** Draws single frames of a project, from one browser that is kept warm. */
export class PreviewRenderer {
  private readonly store: ProjectStore;
  private readonly launch: LaunchBrowser;
  private readonly getUrl: GetProjectUrl;
  private browser: Promise<Browser> | undefined;
  private readonly lanes: Record<LaneName, Lane> = {
    main: { queue: createQueue(), renderer: undefined },
    thumbnails: { queue: createQueue(), renderer: undefined },
  };

  constructor(store: ProjectStore, launch: LaunchBrowser, getUrl: GetProjectUrl) {
    this.store = store;
    this.launch = launch;
    this.getUrl = getUrl;
  }

  /** One frame, exactly as it will export. `size` is its longest side. */
  still(slug: string, time: number, options: { size: number; only?: string[] }): Promise<Picture> {
    return this.use("main", async (renderer) => {
      const project = this.view(slug);
      await renderer.load(project, options.only);
      await renderer.seek(time);
      const scale = Math.min(1, options.size / Math.max(project.width, project.height));
      return {
        image: await renderer.screenshot({ quality: 88, scale }),
        problems: await renderer.problems(),
      };
    });
  }

  contactSheet(slug: string, times: number[], only?: string[]): Promise<Picture> {
    return this.use("main", async (renderer, browser) => {
      const project = this.view(slug);
      const layout = layOutSheet(project, times.length);
      await renderer.load(project, only);
      const frames: SheetFrame[] = [];
      for (const time of times) {
        await renderer.seek(time);
        const scale = layout.cellWidth / project.width;
        frames.push({ time, image: await renderer.screenshot({ quality: 82, scale }) });
      }
      return {
        problems: await renderer.problems(),
        image: await drawContactSheet(browser, frames, layout),
      };
    });
  }

  /** The elements of a scene clip as they are drawn at a moment. */
  layersAt(
    slug: string,
    clip: string,
    time: number,
  ): Promise<{ layers: DrawnLayer[]; problems: ClipProblem[] }> {
    return this.use("main", async (renderer) => {
      await renderer.load(this.view(slug), [clip]);
      await renderer.seek(time);
      return { layers: await renderer.layers(clip), problems: await renderer.problems() };
    });
  }

  /** The words in the picture at some moments. */
  readTexts(
    slug: string,
    times: number[],
  ): Promise<{ samples: TextSample[]; problems: ClipProblem[] }> {
    return this.use("main", async (renderer) => {
      await renderer.load(this.view(slug));
      const samples: TextSample[] = [];
      for (const time of times) {
        await renderer.seek(time);
        samples.push({ time, texts: await renderer.texts() });
      }
      return { samples, problems: await renderer.problems() };
    });
  }

  inspectFilm(slug: string, film: Asset): Promise<FilmDetails> {
    return this.use("main", async (renderer) => {
      const project = this.view(slug);
      const track = project.tracks.find(({ kind }) => kind === "visual")?.id ?? "";
      const clip: Clip = {
        id: "probe",
        type: "film",
        asset: film.id,
        track,
        start: 0,
        dur: 1,
        name: film.name,
      };
      await renderer.load({ ...project, clips: [clip] });
      await renderer.seek(0);
      const { width, height, fps, frames, marks } = await renderer.filmInfo(clip.id);
      return { w: width, h: height, fps, frames, marks };
    });
  }

  /** Runs Web Audio code and resolves with the WAV it makes. */
  synthesize(slug: string, code: string, dur: number): Promise<{ wav: Buffer; peak: number }> {
    return this.use("main", async (renderer) => {
      const { wav, peak } = await renderer.synthesize(slug, code, dur);
      return { wav: Buffer.from(wav, "base64"), peak };
    });
  }

  /** A picture of one clip by itself. Resolves with its file. */
  async thumbnail(
    slug: string,
    clipId: string,
    sourceTime: number,
    size: ThumbnailSize = "small",
  ): Promise<string> {
    const openProject = this.store.get(slug);
    const clip = requireClip(openProject, clipId);
    const project = viewProject(openProject);
    const key = thumbnailKey(project, clip, sourceTime);
    const file = path.join(openProject.dir, "cache", `th-${size}-${key}.jpg`);
    if (fs.existsSync(file)) return file;

    return this.use("thumbnails", async (renderer) => {
      if (fs.existsSync(file)) return file;
      const { width, height } = project;
      await renderer.load({
        ...project,
        clips: [withoutMotion(clip)],
        tracks: project.tracks.map((track) => ({ ...track, hidden: false })),
      });
      await renderer.seek(sourceTime);
      const scale = Math.min(1, THUMBNAIL_SIZES[size] / Math.max(width, height));
      fs.writeFileSync(file, await renderer.screenshot({ quality: 70, scale }));
      return file;
    });
  }

  close(): void {
    const { browser } = this;
    this.forgetBrowser();
    browser?.then((running) => running.close()).catch(() => {});
  }

  private view(slug: string): ProjectView {
    return viewProject(this.store.get(slug));
  }

  /** Waits for the lane, then draws. If the browser was lost, tries once more with a new one. */
  private use<Result>(
    name: LaneName,
    draw: (renderer: RemoteRenderer, browser: Browser) => Promise<Result>,
  ): Promise<Result> {
    const attempt = async () => {
      const browser = await this.getBrowser();
      return draw(await this.getRenderer(this.lanes[name], browser), browser);
    };
    return this.lanes[name].queue(async () => {
      try {
        return await attempt();
      } catch (error) {
        if (!(error instanceof BrowserLostError)) throw error;
        this.forgetBrowser();
        return attempt();
      }
    });
  }

  private async getBrowser(): Promise<Browser> {
    if (this.browser && (await this.browser).isClosed) this.forgetBrowser();
    if (!this.browser) {
      const launching = this.launch();
      this.browser = launching;
      launching.catch(() => this.forgetBrowser());
    }
    return this.browser;
  }

  private getRenderer(lane: Lane, browser: Browser): Promise<RemoteRenderer> {
    if (!lane.renderer) {
      const opening = RemoteRenderer.open(browser, this.getUrl);
      lane.renderer = opening;
      opening.catch(() => {
        lane.renderer = undefined;
      });
    }
    return lane.renderer;
  }

  private forgetBrowser(): void {
    this.browser = undefined;
    for (const lane of Object.values(this.lanes)) lane.renderer = undefined;
  }
}

/** The clip as it looks at rest, starting at zero, so that a time in it is a time in its source. */
const withoutMotion = (clip: Clip): Clip => ({
  ...clip,
  start: 0,
  dur: 1e4,
  opacity: 1,
  blend: undefined,
  enter: undefined,
  exit: undefined,
  keyframes: undefined,
  reveal: undefined,
  parent: undefined,
  group: undefined,
  wiggle: undefined,
  time: undefined,
  in: undefined,
  speed: undefined,
});

/** Changes when the picture does. Moving or trimming a clip keeps its thumbnails. */
function thumbnailKey(project: ProjectView, clip: Clip, time: number): string {
  const { type, src, asset, props, text, style, fill, fit, w, h, x, y, scale, filter } = clip;
  const { width, height, background, scenes } = project;
  const { blur, brightness, contrast, saturation, hue, adjust, mask, key } = clip;
  const { glow, grain, split, warp } = clip;
  const look = [
    ...[type, src, asset, props, text, style, fill, fit, w, h, x, y, scale, filter],
    ...[blur, brightness, contrast, saturation, hue, adjust, mask, key],
    ...[glow, grain, split, warp],
  ];
  return hash(JSON.stringify([...look, scenes[src ?? ""]?.hash, width, height, background, time]));
}
