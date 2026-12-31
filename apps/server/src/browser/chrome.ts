/** Starts headless Chrome and talks to it over its own debugging protocol. */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Browser, DevtoolsSession } from "./browser.ts";
import { DevtoolsConnection } from "./devtoolsConnection.ts";

const PLACES = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];

const FLAGS = [
  "--headless=new",
  "--remote-debugging-port=0",
  "--no-first-run",
  "--no-default-browser-check",
  "--hide-scrollbars",
  "--mute-audio",
  "--autoplay-policy=no-user-gesture-required",
  "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding",
  "--disable-backgrounding-occluded-windows",
  "--force-color-profile=srgb",
  "--disable-features=Translate",
];

const START_ATTEMPTS = 200;
const START_INTERVAL = 50;

export const findChrome = (): string | undefined =>
  PLACES.find((place) => place && fs.existsSync(place));

const running = new Set<ChildProcess>();

/** Chrome outlives us unless we stop it. */
export function closeAllChromes(): void {
  for (const process of running) process.kill();
}

export async function launchChrome(): Promise<Browser> {
  const executable = findChrome();
  if (!executable) {
    throw new Error("Google Chrome was not found. Install it, or set CHROME to its path.");
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-"));
  const process = spawn(executable, [...FLAGS, `--user-data-dir=${profile}`, "about:blank"], {
    stdio: "ignore",
  });
  running.add(process);
  let hasExited = false;
  let connection: DevtoolsConnection | undefined;
  process.on("exit", () => {
    hasExited = true;
    running.delete(process);
    connection?.close();
    fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => {});
  });

  const address = await readDebuggingAddress(profile, () => hasExited);
  if (!address) {
    process.kill();
    throw new Error("Chrome did not start");
  }
  /* Without its connection nothing can reach this Chrome again, so let it go. */
  const opened = await DevtoolsConnection.open(address, () => process.kill());
  connection = opened;
  return {
    get isClosed() {
      return opened.isClosed;
    },
    openSession: () => openTab(opened),
    close() {
      opened.close();
      process.kill();
    },
  };
}

/** Chrome writes its port to a file once it listens. */
async function readDebuggingAddress(
  profile: string,
  hasExited: () => boolean,
): Promise<string | null> {
  const file = path.join(profile, "DevToolsActivePort");
  for (let attempt = 0; attempt < START_ATTEMPTS && !hasExited(); attempt++) {
    await sleep(START_INTERVAL);
    if (!fs.existsSync(file)) continue;
    const [port, route] = fs.readFileSync(file, "utf8").split("\n");
    if (route) return `ws://127.0.0.1:${port}${route}`;
  }
  return null;
}

async function openTab(connection: DevtoolsConnection): Promise<DevtoolsSession> {
  const { targetId } = await connection.send<{ targetId: string }>("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await connection.send<{ sessionId: string }>("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  return {
    send: (method, params) => connection.send(method, params, sessionId),
    onEvent: (listener) => connection.onEvent(sessionId, listener),
    close: async () => {
      await connection.send("Target.closeTarget", { targetId });
    },
  };
}
