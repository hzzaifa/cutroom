/** Saved states of a project, a file each in its versions/ folder. They outlive the undo history. */
import fs from "node:fs";
import path from "node:path";
import type { ProjectData } from "@cutroom/contracts/project";
import { checkProjectData, checkSceneNames } from "./checkProjectData.ts";
import type { OpenProject, SceneSources } from "./openProject.ts";
import { createId } from "./values.ts";

export interface Version {
  id: string;
  name: string;
  /** Milliseconds since 1970. */
  at: number;
  /** Saved by itself before an agent began. */
  automatic?: boolean;
}

interface SavedVersion extends Version {
  data: ProjectData;
  scenes: SceneSources;
}

const MAX_AUTOMATIC = 20;

const folderOf = ({ dir }: Pick<OpenProject, "dir">): string => path.join(dir, "versions");

/** With the file it is in. What a version says about itself may not lead to another one. */
interface FoundVersion extends Version {
  file: string;
}

/** Newest first. */
export const listVersions = (project: Pick<OpenProject, "dir">): Version[] =>
  findVersions(project).map(({ id, name, at, automatic }) => ({ id, name, at, automatic }));

function findVersions(project: Pick<OpenProject, "dir">): FoundVersion[] {
  const folder = folderOf(project);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .map((name) => {
      const file = path.join(folder, name);
      const { id, name: title, at, automatic } = readVersion(file);
      return { id, name: title, at, automatic, file };
    })
    .toSorted((a, b) => b.at - a.at);
}

const readVersion = (file: string): SavedVersion =>
  JSON.parse(fs.readFileSync(file, "utf8")) as SavedVersion;

export function saveVersion(project: OpenProject, name: string, automatic?: boolean): Version {
  const version: Version = { id: createId("v"), name, at: Date.now(), automatic };
  fs.mkdirSync(folderOf(project), { recursive: true });
  const { data, scenes } = project;
  const file = path.join(folderOf(project), `${version.at}-${version.id}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...version, data, scenes }));
  const old = findVersions(project).filter((other) => other.automatic);
  for (const extra of old.slice(MAX_AUTOMATIC)) fs.rmSync(extra.file);
  return version;
}

export function loadVersion(project: OpenProject, wanted: string): SavedVersion {
  const versions = findVersions(project);
  const version = versions.find(({ id, name }) => id === wanted || name === wanted);
  if (version) {
    const saved = readVersion(version.file);
    checkProjectData(saved.data);
    checkSceneNames(saved.scenes);
    return saved;
  }
  const names = versions.map(({ id, name }) => `${id} (${name})`).join(", ") || "none";
  throw new Error(`No version "${wanted}". There are: ${names}.`);
}
