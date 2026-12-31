import path from "node:path";
import { app, shell } from "electron";
import { readConfig, type ServerConfig } from "@cutroom/server/config";
import { readSettings } from "./settings.ts";

/** The files that `scripts/copyResources.ts` collected. */
const resourcesDir = (): string =>
  app.isPackaged ? process.resourcesPath : path.join(import.meta.dirname, "resources");

/** The server finds the app's own programs through these. */
export function useBundledTools(): void {
  process.env.CUTROOM_FFMPEG ??= path.join(resourcesDir(), "ffmpeg");
  process.env.CUTROOM_FFPROBE ??= path.join(resourcesDir(), "ffprobe");
  process.env.CUTROOM_SPEECH ??= path.join(resourcesDir(), "speech");
}

/** From the repo it shares projects and settings with `bin/cutroom.mjs`. Installed, it has its own. */
export function readAppConfig(): ServerConfig {
  const config = { ...readConfig(), moveToTrash: (file: string) => shell.trashItem(file) };
  const webDir = path.join(resourcesDir(), "web");
  if (!app.isPackaged) return { ...config, webDir };
  return {
    ...config,
    webDir,
    settingsDir: process.env.CUTROOM_SETTINGS || app.getPath("userData"),
    projectsDir:
      process.env.CUTROOM_HOME ||
      readSettings().projectsDir ||
      path.join(app.getPath("videos"), "Cutroom"),
    connect: { command: path.join(resourcesDir(), "cutroom-mcp"), args: [] },
  };
}
