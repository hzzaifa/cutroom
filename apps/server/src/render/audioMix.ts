import { findAudibleClips } from "@cutroom/contracts/audible";
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import { valueAt } from "@cutroom/player/keyframes";

export interface TimeRange {
  from: number;
  to: number;
}

export interface AudioMix {
  /** ffmpeg arguments that open each clip's file. */
  inputs: string[];
  /** The filter graph that ends in `[a]`. */
  filter: string;
}

const SAMPLE_RATE = 48_000;
const OUTPUT_LABEL = "[a]";

/** How ffmpeg should mix the sound of a part of the timeline, or null when it is silent. */
export function buildAudioMix(
  project: ProjectData,
  { from, to }: TimeRange,
  fileOf: (clip: Clip) => string,
  /* An export's first input is the picture. */
  { isLimited = true, firstInput = 1 } = {},
): AudioMix | null {
  const clips = findAudibleClips(project).filter(
    (clip) => clip.start < to && clip.start + clip.dur > from,
  );
  if (!clips.length) return null;

  const inputs = clips.flatMap((clip) => {
    const sourceSeconds = clip.dur * (clip.speed || 1) + 0.05;
    return ["-ss", String(clip.in || 0), "-t", String(sourceSeconds), "-i", fileOf(clip)];
  });
  const chains = clips.map(
    (clip, index) =>
      `[${index + firstInput}:a:0]${clipFilters(clip, { from, to }).join(",")}[a${index + 1}]`,
  );
  const mix = [
    `amix=inputs=${clips.length}:normalize=0:dropout_transition=0`,
    ...(isLimited ? ["alimiter=limit=0.97:level=false:latency=true"] : []),
    /* Padding without an end can keep ffmpeg busy for ever when nothing else is left to do. */
    `apad=whole_dur=${to - from}`,
    `atrim=0:${to - from}`,
  ].join(",");
  const labels = clips.map((_, index) => `[a${index + 1}]`).join("");
  return { inputs, filter: [...chains, `${labels}${mix}${OUTPUT_LABEL}`].join(";") };
}

/** Straight pieces that a curve between two keyframes is drawn with. */
const CURVE_PIECES = 10;
/** Length of those pieces when keyframes repeat, in seconds. */
const LOOP_PIECE = 0.1;
/** How often the volume is set while it moves, in samples. */
const VOLUME_BLOCK = 240;
const INSTANT = 1e-3;

/** A volume that moves becomes a formula of the time. */
function volumeFilters(clip: Clip): string[] {
  const frames = clip.keyframes?.volume;
  if (!frames?.length) return [`volume=${clip.volume ?? 1}`];

  const times = frames.flatMap(({ t, ease }, index) => {
    const from = frames[index - 1]?.t;
    if (from === undefined || ease === "linear") return [t];
    if (ease === "hold") return [t - INSTANT, t];
    return Array.from(
      { length: CURVE_PIECES },
      (_, piece) => from + ((t - from) * (piece + 1)) / CURVE_PIECES,
    );
  });
  if (clip.loop) {
    for (let time = frames.at(-1)?.t ?? 0; time < clip.dur; time += LOOP_PIECE) times.push(time);
  }
  const points = [0, ...times, clip.dur]
    .filter((time) => time >= 0 && time <= clip.dur)
    .toSorted((a, b) => a - b)
    .map((time) => ({ time, volume: Math.max(0, valueAt(clip, "volume", time)) }));
  const pieces = points.slice(1).flatMap((to, index) => {
    const from = points[index];
    if (!from || to.time - from.time < 1e-6) return [];
    const slope = (to.volume - from.volume) / (to.time - from.time);
    const inside = `gte(t,${from.time.toFixed(4)})*lt(t,${to.time.toFixed(4)})`;
    return `${inside}*(${from.volume.toFixed(4)}+(t-${from.time.toFixed(4)})*${slope.toFixed(5)})`;
  });
  return [`asetnsamples=n=${VOLUME_BLOCK}:p=0`, `volume='${pieces.join("+")}':eval=frame`];
}

function clipFilters(clip: Clip, { from, to }: TimeRange): string[] {
  const { start, dur, speed = 1, fadeIn, fadeOut } = clip;
  const audibleFrom = Math.max(from, start);
  const audibleTo = Math.min(to, start + dur);
  const filters = [`aresample=${SAMPLE_RATE}`, "aformat=sample_fmts=fltp:channel_layouts=stereo"];
  if (speed !== 1) {
    filters.push(`asetrate=${Math.round(SAMPLE_RATE * speed)}`, `aresample=${SAMPLE_RATE}`);
  }
  if (clip.lowpass) filters.push(`lowpass=f=${clip.lowpass}`);
  if (clip.highpass) filters.push(`highpass=f=${clip.highpass}`);
  /* Fades are written against the whole clip. The exported part is cut out after. */
  filters.push(`atrim=0:${dur}`, ...volumeFilters(clip));
  if (fadeIn) filters.push(`afade=t=in:st=0:d=${fadeIn}:curve=tri`);
  if (fadeOut) filters.push(`afade=t=out:st=${Math.max(0, dur - fadeOut)}:d=${fadeOut}:curve=tri`);
  filters.push(
    `atrim=${audibleFrom - start}:${audibleTo - start}`,
    "asetpts=PTS-STARTPTS",
    `adelay=${Math.round((audibleFrom - from) * 1000)}:all=1`,
  );
  return filters;
}
