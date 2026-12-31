import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

interface Settings {
  /** Where the videos are kept, when it isn't the usual place. */
  projectsDir?: string;
}

const settingsFile = (): string => path.join(app.getPath("userData"), "settings.json");

export function readSettings(): Settings {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), "utf8")) as Settings;
  } catch {
    return {};
  }
}

export function writeSettings(settings: Settings): void {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
}
