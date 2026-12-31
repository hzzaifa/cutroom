import fs from "node:fs";
import path from "node:path";
import type { CreateProjectBody } from "@cutroom/contracts/api";
import type { Author, ServerEvent } from "@cutroom/contracts/events";
import type { Operation, OperationResults } from "@cutroom/contracts/operations";
import type { ProjectData, ProjectSummary } from "@cutroom/contracts/project";
import { checkProjectData } from "./checkProjectData.ts";
import { applyOperation } from "./operations/index.ts";
import {
  measureDuration,
  viewProject,
  type OpenProject,
  type SceneSources,
} from "./openProject.ts";
import {
  copyProjectFiles,
  projectFile,
  readProject,
  saveProject,
  watchProject,
  writeNewProject,
} from "./projectFiles.ts";
import { checkLocks } from "./locks.ts";
import { loadVersion, saveVersion, type Version } from "./versions.ts";
import { createId, isSlug, requireFps, requireSize, slugify } from "./values.ts";

const MAX_UNDO = 200;
/** Changes that share a key within this time become one undo step, in milliseconds. */
const MERGE_WINDOW = 2000;
/** An agent that comes back after this long gets a new version to go back to, in milliseconds. */
const AGENT_BREAK = 600_000;

/** An event for one project, or for every open editor. */
export type EventTarget = string | "*";
export type EventListener = (target: EventTarget, event: ServerEvent) => void;

export interface CommitOptions {
  by?: Author;
  label?: string;
  key?: string | null;
}

interface State {
  data: ProjectData;
  scenes: SceneSources;
}

const serialize = ({ data, scenes }: OpenProject): string => JSON.stringify({ data, scenes });

function restore(project: OpenProject, serialized: string): void {
  const { data, scenes } = JSON.parse(serialized) as State;
  project.data = data;
  project.scenes = scenes;
}

function pushUndo(project: OpenProject, state: string): void {
  project.undo.push(state);
  if (project.undo.length > MAX_UNDO) project.undo.shift();
  project.redo = [];
}

/** All projects, and the only way to change one. People and agents share one undo history. */
export class ProjectStore {
  private readonly home: string;
  private readonly open = new Map<string, OpenProject>();
  /** When an agent last changed each project, in milliseconds since 1970. */
  private readonly agentChanges = new Map<string, number>();
  private readonly listeners = new Set<EventListener>();
  /** By project. */
  private readonly stopWatching = new Map<string, () => void>();

  constructor(home: string) {
    this.home = home;
    fs.mkdirSync(home, { recursive: true });
  }

  /** Newest first. */
  list(): ProjectSummary[] {
    return fs
      .readdirSync(this.home)
      .filter((slug) => isSlug(slug) && fs.existsSync(projectFile(this.dirOf(slug))))
      .flatMap((slug) => this.summarize(slug) ?? [])
      .toSorted((a, b) => b.changed - a.changed);
  }

  create(options: CreateProjectBody): OpenProject {
    const { name = "Untitled", background = "#000000" } = options;
    const data: ProjectData = {
      name,
      width: requireSize(options.width ?? 1080),
      height: requireSize(options.height ?? 1920),
      fps: requireFps(options.fps ?? 30),
      background,
      duration: 0,
      tracks: [{ id: createId("t"), name: "Main", kind: "visual" }],
      clips: [],
      assets: [],
      notes: [],
      markers: [],
    };
    const slug = this.findFreeSlug(slugify(name));
    writeNewProject(this.dirOf(slug), data);
    return this.get(slug);
  }

  /** A copy with its own files and a history of its own. */
  duplicate(slug: string): OpenProject {
    const { dir, data } = this.get(slug);
    const name = `${data.name} copy`;
    const copy = this.findFreeSlug(slugify(name));
    copyProjectFiles(dir, this.dirOf(copy));
    writeNewProject(this.dirOf(copy), { ...data, name });
    return this.get(copy);
  }

  /** Hands the project's folder to `discard`. Open editors leave it. */
  async remove(slug: string, discard: (dir: string) => Promise<void>): Promise<void> {
    const { dir } = this.get(slug);
    /* First, or the watcher would report the files that go missing. */
    this.forget(slug);
    await discard(dir);
    this.emit(slug, { type: "removed" });
  }

  get(slug: string): OpenProject {
    const existing = this.open.get(slug);
    if (existing) return existing;

    if (!isSlug(slug)) throw new Error("Bad project name");
    const dir = this.dirOf(slug);
    if (!fs.existsSync(projectFile(dir))) {
      throw new Error(`No project called "${slug}". Use list_projects to see what exists.`);
    }
    const project: OpenProject = {
      slug,
      dir,
      ...readProject(dir),
      rev: 1,
      undo: [],
      redo: [],
      lastChange: { key: null, at: 0 },
      savedJson: undefined,
    };
    this.open.set(slug, project);
    this.watch(project);
    return project;
  }

  /** Applies all operations or none of them. */
  commit<const Operations extends readonly Operation[]>(
    slug: string,
    operations: Operations,
    { by = "user", label = "", key = null }: CommitOptions = {},
  ): OperationResults<Operations> {
    const project = this.get(slug);
    const before = serialize(project);
    if (by === "agent") this.keepBeforeAgent(project);
    const touched = new Set<string>();
    let results: unknown[];
    try {
      results = operations.map((operation) => applyOperation({ project, touched }, operation));
      checkProjectData(project.data);
      if (by === "agent") checkLocks(JSON.parse(before) as State, project);
    } catch (error) {
      restore(project, before);
      throw error;
    }
    if (serialize(project) !== before) {
      const { lastChange } = project;
      const continues =
        key !== null && key === lastChange.key && Date.now() - lastChange.at <= MERGE_WINDOW;
      if (continues) project.redo = [];
      else pushUndo(project, before);
      project.lastChange = { key, at: Date.now() };
      this.finish(project, by, [...touched], label);
    }
    return results as OperationResults<Operations>;
  }

  /** Steps through the history. Returns false when there is nothing to undo or redo. */
  travel(slug: string, direction: "undo" | "redo", by: Author = "user"): boolean {
    const project = this.get(slug);
    const state = project[direction].pop();
    if (state === undefined) return false;
    const before = serialize(project);
    restore(project, state);
    try {
      if (by === "agent") checkLocks(JSON.parse(before) as State, project);
    } catch (error) {
      restore(project, before);
      project[direction].push(state);
      throw error;
    }
    project[direction === "undo" ? "redo" : "undo"].push(before);
    project.lastChange = { key: null, at: 0 };
    this.finish(project, by, [], direction === "undo" ? "Undo" : "Redo");
    return true;
  }

  saveVersion(slug: string, name: string): Version {
    return saveVersion(this.get(slug), name);
  }

  /** Goes back to a saved version, as a change that can be undone. */
  restoreVersion(slug: string, wanted: string, by: Author): Version {
    const project = this.get(slug);
    const { data, scenes, ...version } = loadVersion(project, wanted);
    const before = serialize(project);
    /* What the person asked for since then is not part of the film. */
    const { notes } = project.data;
    restore(project, JSON.stringify({ data: { ...data, notes }, scenes }));
    try {
      if (by === "agent") checkLocks(JSON.parse(before) as State, project);
    } catch (error) {
      restore(project, before);
      throw error;
    }
    pushUndo(project, before);
    project.lastChange = { key: null, at: 0 };
    this.finish(project, by, [], `Version ${version.name}`);
    return version;
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(target: EventTarget, event: ServerEvent): void {
    for (const listener of this.listeners) listener(target, event);
  }

  close(): void {
    for (const slug of [...this.open.keys()]) this.forget(slug);
  }

  /** Null when the project can't be opened, so that one bad project doesn't hide the others. */
  private summarize(slug: string): ProjectSummary | null {
    try {
      const { name, width, height, fps, duration, clips } = this.get(slug).data;
      const changed = fs.statSync(projectFile(this.dirOf(slug))).mtimeMs;
      return { slug, name, width, height, fps, duration, clips: clips.length, changed };
    } catch (error) {
      console.warn(`${slug} can't be opened: ${(error as Error).message}`);
      return null;
    }
  }

  private keepBeforeAgent(project: OpenProject): void {
    const isBack = Date.now() - (this.agentChanges.get(project.slug) ?? 0) > AGENT_BREAK;
    this.agentChanges.set(project.slug, Date.now());
    if (isBack && project.data.clips.length) saveVersion(project, "Before the agent", true);
  }

  private forget(slug: string): void {
    this.stopWatching.get(slug)?.();
    this.stopWatching.delete(slug);
    this.open.delete(slug);
  }

  private dirOf(slug: string): string {
    return path.join(this.home, slug);
  }

  private findFreeSlug(wanted: string): string {
    let slug = wanted;
    for (let n = 2; fs.existsSync(this.dirOf(slug)); n++) slug = `${wanted}-${n}`;
    return slug;
  }

  private finish(project: OpenProject, by: Author, touched: string[], label: string): void {
    project.data.duration = measureDuration(project.data.clips);
    project.rev++;
    saveProject(project);
    const view = viewProject(project);
    this.emit(project.slug, { type: "change", by, touched, label, project: view });
  }

  private watch(project: OpenProject): void {
    const { slug } = project;
    const stop = watchProject(project, {
      onScene: (name, html) =>
        void this.commit(slug, [{ op: "writeScene", name, html }], {
          by: "disk",
          label: `Edit ${name} on disk`,
        }),
      onProject: (data) => {
        pushUndo(project, serialize(project));
        project.data = data;
        this.finish(project, "disk", [], "Edit project.json on disk");
      },
      onProblem: (message) => this.emit(slug, { type: "problem", message }),
    });
    this.stopWatching.set(slug, stop);
  }
}
