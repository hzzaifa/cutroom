import type { Asset, ProjectData } from "@cutroom/contracts/project";
import { mediaFile } from "../media/derivedMedia.ts";
import { runTool } from "../media/ffmpeg.ts";
import { findAsset } from "../projects/openProject.ts";
import { buildAudioMix } from "./audioMix.ts";

export interface Loudness {
  /** How loud the whole film is, in LUFS. Social apps play at about -14. */
  average: number;
  /** The loudest moment before the export's limiter, in dB. Over 0 it gets squashed. */
  peak: number;
}

const lastValue = (report: string, key: string): number | undefined => {
  const values = report.split("\n").filter((line) => line.startsWith(`${key}=`));
  return values.length ? Number(values.at(-1)?.split("=")[1]) : undefined;
};

/** Mixes the film's sound without writing it. Null when it is silent. */
export async function measureLoudness(dir: string, data: ProjectData): Promise<Loudness | null> {
  const range = { from: 0, to: data.duration };
  const fileOf = ({ asset }: { asset?: string }) =>
    mediaFile({ dir }, findAsset(data, asset ?? "") as Asset);
  const mix = buildAudioMix(data, range, fileOf, { isLimited: false, firstInput: 0 });
  if (!mix) return null;
  const report = await runTool("ffmpeg", [
    ...["-v", "error", ...mix.inputs],
    "-filter_complex",
    `${mix.filter};[a]ebur128=metadata=1:peak=true,ametadata=print:file=-[measured]`,
    ...["-map", "[measured]", "-f", "null", "-"],
  ]);
  const text = report.toString();
  const peaks = ["ch0", "ch1"].map((channel) =>
    lastValue(text, `lavfi.r128.true_peaks_${channel}`),
  );
  const loudest = Math.max(...peaks.map((peak) => peak ?? 0), 1e-5);
  return {
    average: lastValue(text, "lavfi.r128.I") ?? -70,
    peak: Math.round(200 * Math.log10(loudest)) / 10,
  };
}
