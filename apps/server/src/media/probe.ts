import { runTool } from "./ffmpeg.ts";

export interface MediaInfo {
  dur: number;
  w?: number;
  h?: number;
  fps?: number;
  hasAudio: boolean;
}

interface ProbeStream {
  codec_type: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  disposition?: { attached_pic?: number };
  side_data_list?: { rotation?: number }[];
}

interface ProbeOutput {
  format: { duration?: string };
  streams: ProbeStream[];
}

export async function probe(file: string): Promise<MediaInfo> {
  const json = await runTool("ffprobe", [
    ...["-v", "error"],
    "-show_format",
    "-show_streams",
    ...["-of", "json"],
    file,
  ]);
  const { format, streams } = JSON.parse(json.toString()) as ProbeOutput;
  /* Cover art in a music file also counts as a video stream. */
  const video = streams.find(
    (stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic,
  );
  const [frames = 0, seconds = 1] = (video?.avg_frame_rate ?? "0/1").split("/").map(Number);
  const isSideways = readRotation(video) % 180 === 90;
  return {
    dur: Number(format.duration) || 0,
    w: isSideways ? video?.height : video?.width,
    h: isSideways ? video?.width : video?.height,
    fps: Number((frames / seconds).toFixed(3)) || undefined,
    hasAudio: streams.some((stream) => stream.codec_type === "audio"),
  };
}

/** Phones store a video sideways, with a note on how to turn it. */
const readRotation = (video: ProbeStream | undefined): number =>
  Math.abs(video?.side_data_list?.find((data) => data.rotation)?.rotation ?? 0);
