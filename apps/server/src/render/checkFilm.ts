/** Looks for what usually goes wrong in a film, so that nobody has to spot it. */
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import type { TextOnScreen } from "@cutroom/contracts/runtime";
import { clipEnd, findAsset } from "../projects/openProject.ts";
import type { Loudness } from "./loudness.ts";

export interface TextSample {
  time: number;
  texts: TextOnScreen[];
}

/** Where in a clip to look: after the entrance, in the middle, and before the exit. */
const LOOK_AT = [0.3, 0.55, 0.85];
const MAX_SAMPLES = 40;
/** Slower readers need this long for a word, in seconds. */
const SECONDS_PER_WORD = 0.25;
/** Of the frame's shorter side. 24 pixels on a 1080 wide video. */
const MIN_TEXT_SIZE = 0.022;
/** How far letters may stick out before it counts, as a part of the frame. */
const TOLERANCE = 0.01;
/** What apps cover on a vertical video, as parts of its height. */
const COVERED = { top: 0.09, bottom: 0.2 };
const QUIET = -24;
const LOUD = -9;

const seconds = (time: number): string => `${Number(time.toFixed(2))}s`;

const visibleClips = ({ clips, tracks }: ProjectData): Clip[] =>
  clips.filter(
    ({ type, track }) => type !== "audio" && !tracks.find(({ id }) => id === track)?.hidden,
  );

export function chooseSampleTimes(data: ProjectData): number[] {
  const wanted = visibleClips(data).flatMap(({ start, dur }) =>
    LOOK_AT.map((part) => Math.round((start + dur * part) * data.fps) / data.fps),
  );
  const times = [...new Set(wanted)].toSorted((a, b) => a - b);
  const step = Math.max(1, times.length / MAX_SAMPLES);
  return times.filter((_, index) => Math.floor(index / step) !== Math.floor((index - 1) / step));
}

/** What the timeline alone tells. */
export function checkTimeline(data: ProjectData): string[] {
  return [...findGaps(data), ...data.clips.flatMap((clip) => checkClip(data, clip))];
}

function findGaps(data: ProjectData): string[] {
  const clips = visibleClips(data).toSorted((a, b) => a.start - b.start);
  if (!clips.length) return ["There is no picture."];
  const gaps: string[] = [];
  let covered = 0;
  for (const clip of [...clips, { start: data.duration, dur: 0 }]) {
    if (clip.start - covered > 1.5 / data.fps) {
      gaps.push(`Nothing is on screen from ${seconds(covered)} to ${seconds(clip.start)}.`);
    }
    covered = Math.max(covered, clip.start + clip.dur);
  }
  return gaps;
}

function checkClip(data: ProjectData, clip: Clip): string[] {
  const { id, name, type, start, dur, in: skipped = 0, speed = 1, text = "", reveal } = clip;
  const problems: string[] = [];
  const asset = findAsset(data, clip.asset ?? "");
  const left = (asset?.dur ?? Infinity) - skipped;
  if ((type === "video" || type === "audio") && dur * speed > left + 0.1) {
    const end = seconds(start + left / speed);
    problems.push(
      `${id} "${name}" runs out at ${end}, before the clip ends at ${seconds(clipEnd(clip))}.`,
    );
  }
  const words = text.split(/\s+/).filter(Boolean).length;
  if (type === "text" && reveal?.by !== "voice" && dur < words * SECONDS_PER_WORD) {
    problems.push(
      `${id} "${name}" is on screen for ${seconds(dur)}, too short to read ${words} words.`,
    );
  }
  return problems;
}

/** What only shows in the picture. A text that is still arriving in one sample is not a problem. */
export function checkTexts(
  { width, height }: Pick<ProjectData, "width" | "height">,
  samples: TextSample[],
): { problems: string[]; hints: string[] } {
  const byText = new Map<string, (TextOnScreen & { time: number })[]>();
  for (const { time, texts } of samples) {
    for (const text of texts) {
      const key = `${text.clip} "${text.text}"`;
      byText.set(key, [...(byText.get(key) ?? []), { ...text, time }]);
    }
  }
  const problems: string[] = [];
  const hints: string[] = [];
  for (const [name, seen] of byText) {
    const at = seconds(seen[0]?.time ?? 0);
    const isInside = ({ box: [x, y, w, h] }: TextOnScreen) =>
      x >= -width * TOLERANCE &&
      y >= -height * TOLERANCE &&
      x + w <= width * (1 + TOLERANCE) &&
      y + h <= height * (1 + TOLERANCE);
    if (!seen.some(isInside)) problems.push(`${name} is cut off by the frame at ${at}.`);

    const size = Math.max(...seen.map((text) => text.size));
    if (size < Math.min(width, height) * MIN_TEXT_SIZE) {
      hints.push(`${name} is only ${Math.round(size)} px at ${at}.`);
    }
    const isCovered = ({ box: [, y, , h] }: TextOnScreen) =>
      y + h < height * COVERED.top || y > height * (1 - COVERED.bottom);
    if (height > width * 1.5 && seen.every(isCovered)) {
      hints.push(`${name} is where apps cover a vertical video, at ${at}.`);
    }
  }
  return { problems, hints: [...hints, ...findOverlaps(samples)] };
}

/** Texts of different clips that lie on each other in two samples in a row. */
function findOverlaps(samples: TextSample[]): string[] {
  const found = new Map<string, string>();
  let before = new Set<string>();
  for (const { time, texts } of samples) {
    const now = new Set<string>();
    texts.forEach((a, index) => {
      for (const b of texts.slice(index + 1)) {
        if (a.clip === b.clip || !overlaps(a, b)) continue;
        const pair = `${a.clip} "${a.text}" and ${b.clip} "${b.text}"`;
        now.add(pair);
        if (before.has(pair) && !found.has(pair)) {
          found.set(pair, `${pair} lie on each other at ${seconds(time)}.`);
        }
      }
    });
    before = now;
  }
  return [...found.values()];
}

function overlaps({ box: a }: TextOnScreen, { box: b }: TextOnScreen): boolean {
  const shared = (axis: 0 | 1) =>
    Math.min(a[axis] + a[axis + 2]!, b[axis] + b[axis + 2]!) - Math.max(a[axis], b[axis]);
  const [across, down] = [shared(0), shared(1)];
  if (across <= 0 || down <= 0) return false;
  return across * down > 0.3 * Math.min(a[2] * a[3], b[2] * b[3]);
}

export function checkLoudness(loudness: Loudness | null): string[] {
  if (!loudness) return ["The film has no sound."];
  const { average, peak } = loudness;
  const hints: string[] = [];
  if (peak > 0)
    hints.push(`The sound peaks at +${peak} dB, so the export squashes it. Turn it down.`);
  if (average < QUIET) hints.push(`The sound is quiet: ${average} LUFS. Aim for about -14.`);
  if (average > LOUD) hints.push(`The sound is very loud: ${average} LUFS. Aim for about -14.`);
  return hints;
}
