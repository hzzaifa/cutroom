/** Projects on disk, a folder each: project.json, scenes/*.html, media/, renders/ and cache/. */
import fs from "node:fs";
import path from "node:path";
import type { ProjectData } from "@cutroom/contracts/project";
import { refuseLinksOut } from "../resolveInside.ts";
import { checkProjectData } from "./checkProjectData.ts";
import type { OpenProject, SceneSources } from "./openProject.ts";

const FOLDERS = ["scenes", "media", "renders", "cache"];
const SCENE_EXTENSION = ".html";

export const projectFile = (dir: string): string => path.join(dir, "project.json");
export const sceneFile = (dir: string, name: string): string =>
  path.join(dir, "scenes", name + SCENE_EXTENSION);

const toJson = (data: ProjectData): string => JSON.stringify(data, null, 1);

function createFolders(dir: string): void {
  for (const folder of FOLDERS) fs.mkdirSync(path.join(dir, folder), { recursive: true });
}

export function writeNewProject(dir: string, data: ProjectData): void {
  createFolders(dir);
  fs.writeFileSync(projectFile(dir), toJson(data));
}

/** Everything but the exports, and what can be made again. */
export function copyProjectFiles(from: string, to: string): void {
  const skipped = new Set(["renders", "cache"].map((folder) => path.join(from, folder)));
  fs.cpSync(from, to, { recursive: true, filter: (file) => !skipped.has(file) });
}

export function readProject(dir: string): { data: ProjectData; scenes: SceneSources } {
  refuseLinksOut(dir);
  const data = JSON.parse(fs.readFileSync(projectFile(dir), "utf8")) as ProjectData;
  checkProjectData(data);
  createFolders(dir);
  const scenes: SceneSources = {};
  for (const name of listSceneNames(dir)) {
    scenes[name] = fs.readFileSync(sceneFile(dir, name), "utf8");
  }
  return { data, scenes };
}

const listSceneNames = (dir: string): string[] =>
  fs
    .readdirSync(path.join(dir, "scenes"))
    .filter((file) => file.endsWith(SCENE_EXTENSION))
    .map((file) => file.slice(0, -SCENE_EXTENSION.length));

export function saveProject(project: OpenProject): void {
  const { dir, data, scenes } = project;
  project.savedJson = toJson(data);
  /* Written aside and swapped in, so a crash can't leave half a file. */
  const temporary = `${projectFile(dir)}.tmp`;
  fs.writeFileSync(temporary, project.savedJson);
  fs.renameSync(temporary, projectFile(dir));

  const onDisk = new Set(listSceneNames(dir));
  for (const [name, source] of Object.entries(scenes)) {
    const file = sceneFile(dir, name);
    if (!onDisk.has(name) || fs.readFileSync(file, "utf8") !== source) {
      fs.writeFileSync(file, source);
    }
    onDisk.delete(name);
  }
  for (const removed of onDisk) fs.rmSync(sceneFile(dir, removed));
}

export interface DiskEdits {
  onScene(name: string, source: string): void;
  onProject(data: ProjectData): void;
  onProblem(message: string): void;
}

/** Wait for an editor to finish writing before reading the file, in milliseconds. */
const SETTLE_TIME = 60;

/** Agents with a shell may edit the files directly. Reports edits that were not ours. */
export function watchProject(project: OpenProject, edits: DiskEdits): () => void {
  const { dir } = project;
  const timers = new Map<string, NodeJS.Timeout>();
  const whenSettled = (file: string, read: () => void) => {
    clearTimeout(timers.get(file));
    const attempt = () => {
      try {
        read();
      } catch (error) {
        edits.onProblem(`${file}: ${(error as Error).message}`);
      }
    };
    timers.set(file, setTimeout(attempt, SETTLE_TIME));
  };

  const readScene = (name: string) => {
    const file = sceneFile(dir, name);
    if (!fs.existsSync(file)) return;
    const source = fs.readFileSync(file, "utf8");
    if (source && source !== project.scenes[name]) edits.onScene(name, source);
  };
  const readData = () => {
    const json = fs.readFileSync(projectFile(dir), "utf8");
    if (json === project.savedJson || json === toJson(project.data)) return;
    const data = JSON.parse(json) as ProjectData;
    checkProjectData(data);
    edits.onProject(data);
  };

  const watchers = [
    fs.watch(path.join(dir, "scenes"), (_event, file) => {
      if (!file?.endsWith(SCENE_EXTENSION)) return;
      const name = file.slice(0, -SCENE_EXTENSION.length);
      whenSettled(`scenes/${file}`, () => readScene(name));
    }),
    fs.watch(dir, (_event, file) => {
      if (file === "project.json") whenSettled(file, readData);
    }),
  ];
  for (const watcher of watchers) watcher.on("error", () => {});

  return () => {
    for (const watcher of watchers) watcher.close();
    for (const timer of timers.values()) clearTimeout(timer);
  };
}
