import { findAudibleClips } from "@cutroom/contracts/audible";
import type { Clip, ProjectData } from "@cutroom/contracts/project";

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
): AudioMix | null {
  const clips = findAudibleClips(project).filter(
    (clip) => clip.start < to && clip.start + clip.dur > from,
  );
  if (!clips.length) return null;

  const inputs = clips.flatMap((clip) => {
    const sourceSeconds = clip.dur * (clip.speed || 1) + 0.05;
    return ["-ss", String(clip.in || 0), "-t", String(sourceSeconds), "-i", fileOf(clip)];
  });
  /* The first input is the picture. */
  const chains = clips.map(
    (clip, index) =>
      `[${index + 1}:a:0]${clipFilters(clip, { from, to }).join(",")}[a${index + 1}]`,
  );
  const mix = [
    `amix=inputs=${clips.length}:normalize=0:dropout_transition=0`,
    "alimiter=limit=0.97:level=false:latency=true",
    "apad",
    `atrim=0:${to - from}`,
  ].join(",");
  const labels = clips.map((_, index) => `[a${index + 1}]`).join("");
  return { inputs, filter: [...chains, `${labels}${mix}${OUTPUT_LABEL}`].join(";") };
}

function clipFilters(clip: Clip, { from, to }: TimeRange): string[] {
  const { start, dur, speed = 1, volume = 1, fadeIn, fadeOut } = clip;
  const audibleFrom = Math.max(from, start);
  const audibleTo = Math.min(to, start + dur);
  const filters = [`aresample=${SAMPLE_RATE}`, "aformat=sample_fmts=fltp:channel_layouts=stereo"];
  if (speed !== 1) {
    filters.push(`asetrate=${Math.round(SAMPLE_RATE * speed)}`, `aresample=${SAMPLE_RATE}`);
  }
  /* Fades are written against the whole clip. The exported part is cut out after. */
  filters.push(`atrim=0:${dur}`, `volume=${volume}`);
  if (fadeIn) filters.push(`afade=t=in:st=0:d=${fadeIn}:curve=tri`);
  if (fadeOut) filters.push(`afade=t=out:st=${Math.max(0, dur - fadeOut)}:d=${fadeOut}:curve=tri`);
  filters.push(
    `atrim=${audibleFrom - start}:${audibleTo - start}`,
    "asetpts=PTS-STARTPTS",
    `adelay=${Math.round((audibleFrom - from) * 1000)}:all=1`,
  );
  return filters;
}
