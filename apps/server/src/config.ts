import os from "node:os";
import path from "node:path";
import type { ConnectAnswer } from "@cutroom/contracts/api";
import { moveToTrash } from "./projects/moveToTrash.ts";

export const DEFAULT_PORT = 4747;

export interface ServerConfig {
  /** 0 picks a free port. */
  port: number;
  /** Each project is a folder in here. */
  projectsDir: string;
  /** For what is remembered about this computer's projects, outside of them. */
  settingsDir: string;
  /** The built editor. */
  webDir: string;
  /** How an agent starts its connection to Cutroom. */
  connect: ConnectAnswer;
  moveToTrash(file: string): Promise<void>;
}

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

export const LAUNCHER_PATH = path.join(REPO_ROOT, "bin", "cutroom.mjs");

/** Settings for running from the repo. The desktop app brings its own. */
export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: Number(env.CUTROOM_PORT) || DEFAULT_PORT,
    projectsDir: env.CUTROOM_HOME || path.join(REPO_ROOT, "projects"),
    settingsDir: env.CUTROOM_SETTINGS || path.join(os.homedir(), ".cutroom"),
    webDir: path.join(REPO_ROOT, "apps", "web", "dist"),
    connect: { command: "node", args: [LAUNCHER_PATH, "mcp"] },
    moveToTrash,
  };
}
