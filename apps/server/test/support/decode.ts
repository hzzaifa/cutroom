/** Reads exported videos back, to check every frame and every sample. */
import { execFileSync } from "node:child_process";

export const WIDTH = 320;
export const HEIGHT = 180;
export const SAMPLE_RATE = 48_000;

const BITS = 10;
const BAR_WIDTH = WIDTH / BITS;
const BARS_Y = 45;
const DOT_Y = 135;

/**
 * Shows the frame number as ten black or white bars, which survive encoding, and a dot that a CSS
 * animation moves across in two seconds.
 */
export const FRAME_COUNTER_SCENE = `<style>
  @keyframes move { from { transform: translateX(0) } to { transform: translateX(${WIDTH}px) } }
  .dot { position: absolute; left: 0; top: 90px; width: 4px; height: 90px; background: #fff; animation: move 2s linear both }
</style>
<div class="dot"></div>
<script>
  const canvas = scene.canvas();
  scene.onFrame(({ frame }) => {
    for (let bit = 0; bit < ${BITS}; bit++) {
      canvas.fillStyle = (frame >> bit) & 1 ? "#fff" : "#000";
      canvas.fillRect(bit * ${BAR_WIDTH}, 0, ${BAR_WIDTH}, 90);
    }
  });
</script>`;

export interface DecodedFrame {
  /** The number that the bars show. */
  number: number;
  /** Where the dot is. */
  dotX: number;
}

const decode = (args: string[]): Buffer =>
  execFileSync("ffmpeg", ["-v", "error", ...args, "-"], { maxBuffer: 2 ** 30 });

export function readFrames(file: string): DecodedFrame[] {
  const video = decode(["-i", file, "-f", "rawvideo", "-pix_fmt", "gray"]);
  const frameSize = WIDTH * HEIGHT;
  return Array.from({ length: video.length / frameSize }, (_, index) =>
    readFrame(video.subarray(index * frameSize, (index + 1) * frameSize)),
  );
}

function readFrame(pixels: Buffer): DecodedFrame {
  let number = 0;
  for (let bit = 0; bit < BITS; bit++) {
    const pixel = pixels[BARS_Y * WIDTH + bit * BAR_WIDTH + BAR_WIDTH / 2] ?? 0;
    if (pixel > 128) number |= 1 << bit;
  }
  const row = pixels.subarray(DOT_Y * WIDTH, (DOT_Y + 1) * WIDTH);
  return { number, dotX: row.indexOf(Math.max(...row)) };
}

export function readSamples(file: string): Float32Array {
  const audio = decode(["-i", file, "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le"]);
  return new Float32Array(Uint8Array.from(audio).buffer);
}

/** When the sound is first louder than this, in seconds. */
export function findSound(samples: Float32Array, from: number, loudness: number): number {
  const index = samples.findIndex(
    (sample, position) => position >= from * SAMPLE_RATE && Math.abs(sample) > loudness,
  );
  return index / SAMPLE_RATE;
}

export const findPeak = (samples: Float32Array, from: number, to: number): number =>
  samples
    .subarray(from * SAMPLE_RATE, to * SAMPLE_RATE)
    .reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
