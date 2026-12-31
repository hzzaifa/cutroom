/** What an agent runs when it works with the installed app. It opens the app if it is closed. */
import { spawn } from "node:child_process";
import path from "node:path";
import { DEFAULT_PORT } from "@cutroom/server/config";
import { ensureRunning } from "@cutroom/server/isRunning";
import { runStdioProxy } from "@cutroom/server/mcp/stdioProxy";

const port = Number(process.env.CUTROOM_PORT) || DEFAULT_PORT;
const baseUrl = `http://127.0.0.1:${port}`;

/** Cutroom.app/Contents/MacOS/Cutroom */
const appBundle = path.resolve(process.execPath, "../../..");

function openApp(): void {
  /* An app that `open` starts doesn't get our environment by itself. */
  const settings = ["CUTROOM_PORT", "CUTROOM_HOME"].flatMap((name) =>
    process.env[name] ? ["--env", `${name}=${process.env[name]}`] : [],
  );
  /* This process runs as Node, and `open` would pass that on. */
  const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
  spawn("/usr/bin/open", [...settings, appBundle], {
    env,
    detached: true,
    stdio: "ignore",
  }).unref();
}

runStdioProxy(baseUrl, () => ensureRunning(baseUrl, openApp));
