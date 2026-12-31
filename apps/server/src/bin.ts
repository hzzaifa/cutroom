/**
 * cutroom          start the editor and open it in its own window
 * cutroom serve    start it without opening a window
 * cutroom mcp      what an agent runs: starts the editor if needed and passes messages to it
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { closeAllChromes, findChrome, launchChrome } from "./browser/chrome.ts";
import { LAUNCHER_PATH, readConfig } from "./config.ts";
import { startServer } from "./http/startServer.ts";
import { ensureRunning } from "./isRunning.ts";
import { runStdioProxy } from "./mcp/stdioProxy.ts";

const config = readConfig();
const baseUrl = `http://127.0.0.1:${config.port}`;

const runDetached = (command: string, args: string[]): void =>
  spawn(command, args, { detached: true, stdio: "ignore" }).unref();

const ensureServer = (): Promise<void> =>
  ensureRunning(baseUrl, () => runDetached(process.execPath, [LAUNCHER_PATH, "serve"]));

async function serve(): Promise<void> {
  process.on("exit", closeAllChromes);
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
  try {
    const { url } = await startServer(config, launchChrome);
    console.log(`Cutroom is running at ${url}`);
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    if (code !== "EADDRINUSE") throw error;
    throw new Error(`${message}. Cutroom may already be running at ${baseUrl}`, { cause: error });
  }
}

async function open(): Promise<void> {
  await ensureServer();
  const chrome = findChrome();
  if (chrome) runDetached(chrome, [`--app=${baseUrl}/`, "--window-size=1500,950"]);
  console.log(`Cutroom is running at ${baseUrl}`);
}

function requireBuild(): void {
  if (fs.existsSync(path.join(config.webDir, "index.html"))) return;
  throw new Error("The editor isn't built yet. Run: pnpm install && pnpm build");
}

async function main(command = "open"): Promise<void> {
  switch (command) {
    case "open":
      requireBuild();
      return open();
    case "serve":
      return serve();
    case "mcp":
      requireBuild();
      return runStdioProxy(baseUrl, ensureServer);
    default:
      throw new Error("Use: cutroom [open | serve | mcp]");
  }
}

try {
  await main(process.argv[2]);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
