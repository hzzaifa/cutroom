/** Saved states of a project, a file each in its versions/ folder. They outlive the undo history. */
import fs from "node:fs";
import path from "node:path";
import type { ProjectData } from "@cutroom/contracts/project";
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

const fileOf = (project: Pick<OpenProject, "dir">, { at, id }: Version): string =>
  path.join(folderOf(project), `${at}-${id}.json`);

/** Newest first. */
export function listVersions(project: Pick<OpenProject, "dir">): Version[] {
  const folder = folderOf(project);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .map((file) => readVersion(path.join(folder, file)))
    .map(({ id, name, at, automatic }) => ({ id, name, at, automatic }))
    .toSorted((a, b) => b.at - a.at);
}

const readVersion = (file: string): SavedVersion =>
  JSON.parse(fs.readFileSync(file, "utf8")) as SavedVersion;

export function saveVersion(project: OpenProject, name: string, automatic?: boolean): Version {
  const version: Version = { id: createId("v"), name, at: Date.now(), automatic };
  fs.mkdirSync(folderOf(project), { recursive: true });
  const { data, scenes } = project;
  fs.writeFileSync(fileOf(project, version), JSON.stringify({ ...version, data, scenes }));
  const old = listVersions(project).filter((other) => other.automatic);
  for (const extra of old.slice(MAX_AUTOMATIC)) fs.rmSync(fileOf(project, extra));
  return version;
}

export function loadVersion(project: OpenProject, wanted: string): SavedVersion {
  const versions = listVersions(project);
  const version = versions.find(({ id, name }) => id === wanted || name === wanted);
  if (version) return readVersion(fileOf(project, version));
  const names = versions.map(({ id, name }) => `${id} (${name})`).join(", ") || "none";
  throw new Error(`No version "${wanted}". There are: ${names}.`);
}
