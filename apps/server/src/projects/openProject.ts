import type { Asset, Clip, ProjectData, ProjectView } from "@cutroom/contracts/project";
import type { PropDefinitions } from "@cutroom/contracts/project";
import { usesMoments } from "@cutroom/scene/buildScene";
import { readProps } from "@cutroom/scene/props";
import { hash, roundTime } from "./values.ts";

/** Scene sources by name. */
export type SceneSources = Record<string, string>;

/** A project in memory. */
export interface OpenProject {
  slug: string;
  dir: string;
  data: ProjectData;
  scenes: SceneSources;
  /** Goes up with every change. */
  rev: number;
  /** Earlier states, as JSON. */
  undo: string[];
  redo: string[];
  /** The last change, so that one drag becomes one undo step. */
  lastChange: { key: string | null; at: number };
  /** What we last wrote to project.json, to tell our own writes from somebody else's. */
  savedJson: string | undefined;
}

export const findAsset = (data: ProjectData, reference: string | undefined): Asset | undefined =>
  data.assets.find(({ id, name, file }) => [id, name, file].includes(reference));

export function requireClip(project: OpenProject, id: string): Clip {
  const clip = project.data.clips.find((candidate) => candidate.id === id);
  if (!clip) throw new Error(`No clip with id "${id}" in "${project.slug}".`);
  return clip;
}

export const clipEnd = (clip: Clip): number => clip.start + clip.dur;

export const measureDuration = (clips: Clip[]): number =>
  roundTime(Math.max(0, ...clips.map(clipEnd)));

/** What the editor and the exporter get: everything but the scenes' sources. */
export function viewProject({
  slug,
  data,
  scenes,
  rev = 0,
  undo = [],
  redo = [],
}: Pick<OpenProject, "slug" | "data" | "scenes"> & Partial<OpenProject>): ProjectView {
  const summaries: ProjectView["scenes"] = {};
  for (const [name, source] of Object.entries(scenes)) {
    summaries[name] = {
      hash: hash(source),
      usesMoments: usesMoments(source) || undefined,
      ...readPropsSafely(source),
    };
  }
  return {
    slug,
    rev,
    ...data,
    scenes: summaries,
    canUndo: undo.length > 0,
    canRedo: redo.length > 0,
  };
}

function readPropsSafely(source: string): { props: PropDefinitions; problem?: string } {
  try {
    return { props: readProps(source) };
  } catch (error) {
    return { props: {}, problem: (error as Error).message };
  }
}
