import { setTimeout as sleep } from "node:timers/promises";
import type { ClipProblem } from "@cutroom/contracts/events";
import type { ProjectView } from "@cutroom/contracts/project";
import type { DrawnLayer, FilmInfo, RendererPage, TextOnScreen } from "@cutroom/contracts/runtime";
import { BrowserPage, type Browser, type ScreenshotOptions } from "../browser/browser.ts";

const READY_INTERVAL = 30;

type Method = keyof RendererPage;

/** Calls the export page's `window.__cutroomRenderer` from outside the browser. */
export class RemoteRenderer {
  private readonly page: BrowserPage;

  private constructor(page: BrowserPage) {
    this.page = page;
  }

  static async open(browser: Browser, baseUrl: string): Promise<RemoteRenderer> {
    const page = await BrowserPage.open(browser, 640, 640);
    await page.goto(`${baseUrl}/render.html`);
    while (!(await page.evaluate("Boolean(window.__cutroomRenderer)"))) await sleep(READY_INTERVAL);
    return new RemoteRenderer(page);
  }

  async load(project: ProjectView, only: string[] | null = null, snapshot = ""): Promise<void> {
    await this.page.resize(project.width, project.height);
    await this.call("load", project, only, snapshot);
  }

  async seek(time: number): Promise<void> {
    await this.call("seek", time);
  }

  problems(): Promise<ClipProblem[]> {
    return this.call("problems");
  }

  layers(clip: string): Promise<DrawnLayer[]> {
    return this.call("layers", clip);
  }

  texts(): Promise<TextOnScreen[]> {
    return this.call("texts");
  }

  filmInfo(clip: string): Promise<FilmInfo> {
    return this.call("filmInfo", clip);
  }

  synthesize(slug: string, code: string, dur: number): Promise<{ wav: string; peak: number }> {
    return this.call("synthesize", slug, code, dur);
  }

  screenshot(options: ScreenshotOptions): Promise<Buffer> {
    return this.page.screenshot(options);
  }

  private call<Name extends Method>(
    method: Name,
    ...args: Parameters<RendererPage[Name]>
  ): Promise<Awaited<ReturnType<RendererPage[Name]>>> {
    const list = args.map((arg) => JSON.stringify(arg)).join(",");
    return this.page.evaluate(`window.__cutroomRenderer.${method}(${list})`);
  }
}
