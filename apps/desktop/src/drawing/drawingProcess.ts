/**
 * The other end of `drawingBrowser.ts`: an invisible copy of the app that only draws previews and
 * exports, in hidden windows. It is a process of its own because it needs standard sRGB colours,
 * whatever the screen has, and that can only be chosen for a whole process.
 */
import { app, BrowserWindow } from "electron";
import { limitPermissions } from "../permissions.ts";
import type { Message, Request } from "./messages.ts";

const DRAWING_SESSION = "drawing";
const DEVTOOLS_VERSION = "1.3";

const windows = new Map<number, BrowserWindow>();

const send = (message: Message): void => {
  process.send?.(message);
};

export async function runDrawingProcess(): Promise<void> {
  /* No icon in the Dock. */
  if (process.platform === "darwin") app.setActivationPolicy("prohibited");
  app.on("window-all-closed", () => {});
  process.on("disconnect", () => app.exit());
  await app.whenReady();
  limitPermissions(DRAWING_SESSION);
  process.on("message", (request: Request) => void answer(request));
  send({ type: "ready" });
}

async function answer(request: Request): Promise<void> {
  const { id } = request;
  try {
    send({ type: "answer", id, result: await perform(request) });
  } catch (error) {
    const isLost = request.type === "send" && !windows.has(request.window);
    send({ type: "answer", id, error: (error as Error).message, isLost });
  }
}

async function perform(request: Request): Promise<unknown> {
  switch (request.type) {
    case "open":
      return openWindow(request.window);
    case "close":
      return windows.get(request.window)?.destroy();
    case "send": {
      const window = windows.get(request.window);
      if (!window) throw new Error("The hidden window closed");
      return window.webContents.debugger.sendCommand(request.method, request.params);
    }
  }
}

async function openWindow(id: number): Promise<void> {
  /* Not `offscreen`: those windows leave canvas drawings out of screenshots. */
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
      partition: DRAWING_SESSION,
    },
  });
  windows.set(id, window);
  window.once("closed", () => windows.delete(id));
  const { webContents } = window;
  /* Calls to a crashed page are never answered. The app starts a new process. */
  webContents.once("render-process-gone", () => app.exit(1));
  webContents.setAudioMuted(true);
  await window.loadURL("about:blank");
  webContents.debugger.attach(DEVTOOLS_VERSION);
  webContents.debugger.on("message", (_event, method) =>
    send({ type: "event", window: id, method }),
  );
}
