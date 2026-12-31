/** Lets the server draw with the browser that the app is made of, so that none has to be installed. */
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { app } from "electron";
import {
  BrowserLostError,
  type DevtoolsSession,
  type LaunchBrowser,
} from "@cutroom/server/browser";
import { DRAWING_FLAG, type Message, type Request } from "./messages.ts";

/** A call that takes longer than this will never be answered, in milliseconds. */
const CALL_TIMEOUT = 45_000;

interface PendingCall {
  resolve(result: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

/** Leaves out the id, for each kind of request. */
type RequestBody = Request extends infer Kind
  ? Kind extends Request
    ? Omit<Kind, "id">
    : never
  : never;

class DrawingProcess {
  readonly ready: Promise<void>;
  isClosed = false;
  private readonly child: ChildProcess;
  private readonly calls = new Map<number, PendingCall>();
  private readonly listeners = new Map<number, (method: string) => void>();
  private nextId = 1;

  constructor() {
    this.child = spawn(
      process.execPath,
      [
        ...(app.isPackaged ? [] : [app.getAppPath()]),
        DRAWING_FLAG,
        "--force-color-profile=srgb",
        `--user-data-dir=${path.join(app.getPath("userData"), "Drawing")}`,
      ],
      { stdio: ["ignore", "ignore", "ignore", "ipc"] },
    );
    this.ready = new Promise((resolve, reject) => {
      this.child.on("message", (message: Message) => {
        if (message.type === "ready") resolve();
        else this.receive(message);
      });
      this.child.once("error", reject);
      this.child.once("exit", () => {
        this.close();
        reject(new BrowserLostError("The drawing process stopped"));
      });
    });
    this.ready.catch(() => this.close());
  }

  call(request: RequestBody): Promise<unknown> {
    if (this.isClosed) return Promise.reject(new BrowserLostError("The drawing process stopped"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.close(), CALL_TIMEOUT);
      this.calls.set(id, { resolve, reject, timer });
      this.child.send({ ...request, id });
    });
  }

  onEvent(window: number, listener: (method: string) => void): void {
    this.listeners.set(window, listener);
  }

  close(): void {
    if (this.isClosed) return;
    this.isClosed = true;
    for (const { reject, timer } of this.calls.values()) {
      clearTimeout(timer);
      reject(new BrowserLostError("The drawing process stopped"));
    }
    this.calls.clear();
    this.child.kill();
  }

  private receive(message: Exclude<Message, { type: "ready" }>): void {
    if (message.type === "event") {
      this.listeners.get(message.window)?.(message.method);
      return;
    }
    const call = this.calls.get(message.id);
    if (!call) return;
    this.calls.delete(message.id);
    clearTimeout(call.timer);
    const { result, error, isLost } = message;
    if (error === undefined) call.resolve(result);
    else call.reject(isLost ? new BrowserLostError(error) : new Error(error));
  }
}

let current: DrawingProcess | null = null;
let nextWindow = 1;

async function getProcess(): Promise<DrawingProcess> {
  if (!current || current.isClosed) current = new DrawingProcess();
  const drawing = current;
  await drawing.ready;
  return drawing;
}

export const closeDrawingProcess = (): void => current?.close();

/** All browsers share one process. Closing one only closes its own windows. */
export const launchDrawingBrowser: LaunchBrowser = async () => {
  const drawing = await getProcess();
  const windows = new Set<number>();
  let isClosed = false;

  const closeWindow = async (window: number) => {
    if (!windows.delete(window) || drawing.isClosed) return;
    await drawing.call({ type: "close", window });
  };

  return {
    get isClosed() {
      return isClosed || drawing.isClosed;
    },
    async openSession(): Promise<DevtoolsSession> {
      const window = nextWindow++;
      windows.add(window);
      await drawing.call({ type: "open", window });
      return {
        send: <Result>(method: string, params: Record<string, unknown> = {}) =>
          drawing.call({ type: "send", window, method, params }) as Promise<Result>,
        onEvent: (listener) => drawing.onEvent(window, listener),
        close: () => closeWindow(window),
      };
    },
    close() {
      isClosed = true;
      for (const window of windows) closeWindow(window).catch(() => {});
    },
  };
};
