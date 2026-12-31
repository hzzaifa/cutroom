/** Projects in the words an agent works with: names over ids, and nothing it can't use. */
import type { Asset, Clip, ProjectData, Track } from "@cutroom/contracts/project";
import type { Cutroom } from "../cutroom.ts";
import { clipEnd, viewProject } from "../projects/openProject.ts";

export const editorUrl = ({ baseUrl }: Cutroom, slug: string): string => `${baseUrl}/p/${slug}`;

export function describeClip({ tracks }: ProjectData, clip: Clip) {
  const { id, type, name, track, start, dur, ...rest } = clip;
  return {
    id,
    type,
    name,
    track: tracks.find((candidate) => candidate.id === track)?.name,
    start,
    end: Number(clipEnd(clip).toFixed(3)),
    dur,
    ...rest,
  };
}

const describeTrack = ({ name, kind, muted, hidden, locked }: Track) => ({
  name,
  kind,
  muted: muted || undefined,
  hidden: hidden || undefined,
  locked: locked || undefined,
});

/** Without its folder, and without the code that made it, which can be long. */
export function describeAsset({ root: _root, code, marks, words, ...asset }: Asset) {
  return {
    ...asset,
    words: words?.length,
    madeWithCode: code ? true : undefined,
    marks: marks?.length
      ? marks.map(({ label, t }) => `${label} ${t.toFixed(2)}s`).join(", ")
      : undefined,
  };
}

export function describeProject(cutroom: Cutroom, slug: string) {
  const project = cutroom.store.get(slug);
  const { data, dir } = project;
  const scenes = Object.entries(viewProject(project).scenes);
  return {
    project: slug,
    name: data.name,
    url: editorUrl(cutroom, slug),
    folder: dir,
    width: data.width,
    height: data.height,
    fps: data.fps,
    background: data.background,
    duration: data.duration,
    tracks: data.tracks.map(describeTrack),
    clips: data.clips.toSorted((a, b) => a.start - b.start).map((clip) => describeClip(data, clip)),
    scenes: Object.fromEntries(scenes.map(([name, { props }]) => [name, { props }])),
    media: data.assets.map(describeAsset),
    markers: data.markers,
    openNotes: data.notes.filter(({ done }) => !done).length,
  };
}
