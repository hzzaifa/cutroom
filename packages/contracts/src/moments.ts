import { findAudibleClips } from "./audible.ts";
import type { Clip, ProjectData, SpokenWord } from "./project.ts";

/** What happens on the timeline while a clip plays, in seconds of the clip's own source. */
export interface Moments {
  /** Timeline markers by name. */
  cues: Record<string, number>;
  /** What is being said. */
  words: SpokenWord[];
}

const round = (seconds: number): number => Math.round(seconds * 1e4) / 1e4;

/** Every recognised word that can be heard, in seconds of the timeline, in order. */
export function wordsOnTimeline(
  project: Pick<ProjectData, "clips" | "tracks" | "assets">,
): SpokenWord[] {
  return findAudibleClips(project)
    .flatMap((clip) => {
      const words = project.assets.find(({ id }) => id === clip.asset)?.words ?? [];
      const { start, dur, in: skipped = 0, speed = 1 } = clip;
      const onTimeline = (time: number) => round(start + (time - skipped) / speed);
      return words
        .map(({ t, end, word }) => ({ t: onTimeline(t), end: onTimeline(end), word }))
        .filter(({ t, end }) => end > start && t < start + dur);
    })
    .toSorted((a, b) => a.t - b.t);
}

/** Scenes and captions follow these, so that moving a marker or the voice moves them too. */
export function momentsOf(
  project: Pick<ProjectData, "clips" | "tracks" | "assets" | "markers">,
  clip: Clip,
): Moments {
  const { start, dur, in: skipped = 0, speed = 1 } = clip;
  const inClip = (time: number) => round(skipped + (time - start) * speed);
  const cues: Moments["cues"] = {};
  for (const { t, label } of project.markers) if (label) cues[label] = inClip(t);
  const words = wordsOnTimeline(project)
    .filter(({ t, end }) => end > start && t < start + dur)
    .map(({ t, end, word }) => ({ t: inClip(t), end: inClip(end), word }));
  return { cues, words };
}
