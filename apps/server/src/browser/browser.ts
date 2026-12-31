/**
 * The browser that draws previews and exports. The server uses a headless Chrome; the desktop app
 * uses the one it is made of. Both speak the DevTools protocol, so they share everything here.
 */

export interface DevtoolsSession {
  send<Result = unknown>(method: string, params?: Record<string, unknown>): Promise<Result>;
  /** One listener is enough. */
  onEvent(listener: (method: string) => void): void;
  close(): Promise<void>;
}

export interface Browser {
  readonly isClosed: boolean;
  openSession(): Promise<DevtoolsSession>;
  close(): void;
}

export type LaunchBrowser = () => Promise<Browser>;

/** The browser went away, for example because the computer slept. A new one may work. */
export class BrowserLostError extends Error {}

export interface ScreenshotOptions {
  format?: "jpeg" | "png";
  quality?: number;
  scale?: number;
}

interface EvaluateResult {
  result: { value: unknown };
  exceptionDetails?: {
    text: string;
    exception?: { description?: string; value?: string };
  };
}

export class BrowserPage {
  width = 0;
  height = 0;
  private readonly session: DevtoolsSession;
  private onLoad: (() => void) | undefined;

  private constructor(session: DevtoolsSession) {
    this.session = session;
    session.onEvent((method) => {
      if (method === "Page.loadEventFired") this.onLoad?.();
    });
  }

  static async open(browser: Browser, width: number, height: number): Promise<BrowserPage> {
    const page = new BrowserPage(await browser.openSession());
    await page.session.send("Page.enable");
    await page.session.send("Runtime.enable");
    await page.resize(width, height);
    return page;
  }

  async resize(width: number, height: number): Promise<void> {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    await this.session.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  async goto(url: string): Promise<void> {
    const loaded = new Promise<void>((resolve) => {
      this.onLoad = resolve;
    });
    await this.session.send("Page.navigate", { url });
    await loaded;
  }

  /** Runs JavaScript in the page, waits for it, and resolves with its value. */
  async evaluate<Result = unknown>(expression: string): Promise<Result> {
    const { result, exceptionDetails } = await this.session.send<EvaluateResult>(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
    );
    if (exceptionDetails) {
      const { exception, text } = exceptionDetails;
      throw new Error(exception?.description?.split("\n")[0] || exception?.value || text);
    }
    return result.value as Result;
  }

  async screenshot({
    format = "jpeg",
    quality = 95,
    scale = 1,
  }: ScreenshotOptions = {}): Promise<Buffer> {
    const { data } = await this.session.send<{ data: string }>("Page.captureScreenshot", {
      format,
      ...(format === "jpeg" ? { quality } : { optimizeForSpeed: true }),
      clip: { x: 0, y: 0, width: this.width, height: this.height, scale },
    });
    return Buffer.from(data, "base64");
  }

  close(): Promise<void> {
    return this.session.close().catch(() => {});
  }
}
