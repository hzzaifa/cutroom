/** Files made from a project's media with ffmpeg. All but the export's frames are kept in cache/. */
import fs from "node:fs";
import path from "node:path";
import type { Asset, Clip } from "@cutroom/contracts/project";
import { hasValue, valueAt } from "@cutroom/player/keyframes";
import { resolveInside } from "../resolveInside.ts";
import { ffmpeg, runTool } from "./ffmpeg.ts";

interface ProjectFolder {
  dir: string;
}

export const mediaFile = ({ dir }: ProjectFolder, asset: Asset): string =>
  resolveInside(path.join(dir, "media"), asset.file ?? "");

const inProgress = new Map<string, Promise<string>>();

/** Makes a file the first time it is asked for, once, however many ask at the same time. */
async function cached(
  { dir }: ProjectFolder,
  name: string,
  make: (file: string) => Promise<unknown>,
): Promise<string> {
  const file = path.join(dir, "cache", name);
  if (fs.existsSync(file)) return file;
  let job = inProgress.get(file);
  if (!job) {
    const partial = file.replace(/(\.\w+)$/, ".part$1");
    job = make(partial)
      .then(() => {
        fs.renameSync(partial, file);
        return file;
      })
      .finally(() => inProgress.delete(file));
    inProgress.set(file, job);
  }
  return job;
}

/** The sound of an audio or video file, as a WAV the preview can decode. */
export const getAudio = (project: ProjectFolder, asset: Asset): Promise<string> =>
  cached(project, `${asset.id}.wav`, (file) =>
    ffmpeg(
      ...["-i", mediaFile(project, asset)],
      "-vn",
      ...["-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le"],
      file,
    ),
  );

const PEAK_SAMPLE_RATE = 8000;
const PEAKS_PER_SECOND = 50;

/** The loudest moment in each 1/50 second, one byte each. The timeline draws waveforms from it. */
export const getPeaks = (project: ProjectFolder, asset: Asset): Promise<string> =>
  cached(project, `${asset.id}.peaks`, async (file) => {
    const pcm = await runTool("ffmpeg", [
      ...["-v", "error", "-i", mediaFile(project, asset)],
      "-vn",
      ...["-ac", "1", "-ar", String(PEAK_SAMPLE_RATE), "-f", "s16le", "-"],
    ]);
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1);
    fs.writeFileSync(file, computePeaks(samples, PEAK_SAMPLE_RATE / PEAKS_PER_SECOND));
  });

export function computePeaks(samples: Int16Array, samplesPerPeak: number): Uint8Array {
  const peaks = new Uint8Array(Math.ceil(samples.length / samplesPerPeak));
  for (let index = 0; index < peaks.length; index++) {
    let loudest = 0;
    const start = index * samplesPerPeak;
    for (const sample of samples.subarray(start, start + samplesPerPeak)) {
      loudest = Math.max(loudest, Math.abs(sample));
    }
    peaks[index] = Math.min(255, loudest / 128);
  }
  return peaks;
}

/** One frame of a video, for looking at an export's picture outside an export. */
export const getVideoStill = (
  project: ProjectFolder,
  asset: Asset,
  time: number,
): Promise<string> =>
  cached(project, `${asset.id}-${Math.round(time * 1000)}.jpg`, (file) => {
    const inRange = Math.max(0, Math.min(time, (asset.dur ?? 0) - 0.05));
    return ffmpeg(
      ...["-ss", String(inRange), "-i", mediaFile(project, asset)],
      ...["-frames:v", "1", "-q:v", "2"],
      file,
    );
  });

/** Frames of one video clip, ready for an export. */
export interface VideoPlates {
  dir: string;
  count: number;
  /** The second of the file that the first one shows, and how many there are for each second. */
  from: number;
  rate: number;
}

/** Writes every frame an export needs from a video clip, numbered from 0. */
export async function extractPlates(
  project: ProjectFolder,
  asset: Asset,
  clip: Clip,
  fps: number,
  dir: string,
): Promise<VideoPlates> {
  fs.mkdirSync(dir, { recursive: true });
  const isRemapped = hasValue(clip, "time");
  const speed = isRemapped ? 1 : clip.speed || 1;
  const { from, to } = isRemapped
    ? remappedRange(clip, fps)
    : { from: clip.in || 0, to: (clip.in || 0) + clip.dur * speed };
  /* Slow motion needs every frame that the file has. */
  const rate = isRemapped ? Math.max(fps, Math.min(MAX_RATE, asset.fps ?? 0)) : fps;
  await ffmpeg(
    ...["-ss", String(from), "-t", String(to - from + 0.2)],
    ...["-i", mediaFile(project, asset)],
    "-an",
    ...["-vf", `setpts=(PTS-STARTPTS)/${speed},fps=${rate}`],
    ...["-start_number", "0", "-q:v", "2"],
    path.join(dir, "%05d.jpg"),
  );
  const count = fs.readdirSync(dir).length;
  if (!count) throw new Error(`no frames in ${asset.name}`);
  return { dir, count, from, rate };
}

const MAX_RATE = 120;

/** The part of the file that a clip with `time` keyframes shows. */
function remappedRange(clip: Clip, fps: number): { from: number; to: number } {
  let [from, to] = [Infinity, 0];
  for (let frame = 0; frame <= clip.dur * fps; frame++) {
    const time = valueAt(clip, "time", frame / fps);
    [from, to] = [Math.min(from, time), Math.max(to, time)];
  }
  return { from, to };
}

/** At the second of the file, or else at the frame of the clip. */
export const plateAt = ({ from, rate }: VideoPlates, time: number): number =>
  Math.max(0, Math.round((time - from) * rate));

export const plateFile = ({ dir, count }: VideoPlates, frame: number): string =>
  path.join(dir, `${String(Math.min(frame, count - 1)).padStart(5, "0")}.jpg`);
