import { ffmpeg } from "../media/ffmpeg.ts";
import type { AudioMix } from "./audioMix.ts";

export interface EncodeOptions {
  /** Numbered pictures, such as `/tmp/frames/%06d.jpg`. */
  frames: string;
  fps: number;
  width: number;
  height: number;
  output: string;
}

const inputArgs = ({ frames, fps }: EncodeOptions): string[] => [
  ...["-framerate", String(fps)],
  ...["-i", frames],
];

const GIF_MAX_WIDTH = 720;
const GIF_MAX_FPS = 20;

export async function encodeGif(options: EncodeOptions): Promise<void> {
  const scale = `fps=${Math.min(options.fps, GIF_MAX_FPS)},scale=${Math.min(options.width, GIF_MAX_WIDTH)}:-2:flags=lanczos`;
  const palette = "split[a][b];[a]palettegen=stats_mode=diff[p]";
  const dither = "[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle";
  await ffmpeg(...inputArgs(options), "-vf", `${scale},${palette};${dither}`, options.output);
}

const COLOR = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
const H264 = ["-c:v", "libx264", "-preset", "medium", "-crf", "18"];

export async function encodeMp4(
  options: EncodeOptions & { dur: number; audio: AudioMix | null },
): Promise<void> {
  const { width, height, dur, audio, output } = options;
  const sound = audio
    ? [
        ...["-filter_complex", audio.filter],
        ...["-map", "0:v", "-map", "[a]"],
        ...["-c:a", "aac", "-b:a", "256k"],
      ]
    : ["-map", "0:v"];
  await ffmpeg(
    ...inputArgs(options),
    ...(audio?.inputs ?? []),
    ...sound,
    ...["-vf", `scale=${width}:${height}:out_color_matrix=bt709:out_range=tv,format=yuv420p`],
    ...COLOR,
    ...H264,
    ...["-t", String(dur)],
    ...["-movflags", "+faststart"],
    output,
  );
}
