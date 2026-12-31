import { createRandom } from "@cutroom/player/random";
import { encodeWav, toBase64 } from "./wav.ts";

const SAMPLE_RATE = 48_000;
const RANDOM_SEED = 7;
/** Quieter than this is silence. */
const SILENCE = 1e-4;
const HEADROOM = 0.98;

type SoundCode = (
  ctx: OfflineAudioContext,
  dur: number,
  out: AudioNode,
  random: () => number,
  load: (name: string) => Promise<AudioBuffer>,
  noise: (seconds?: number) => AudioBufferSourceNode,
) => Promise<void>;

const AsyncFunction = (async () => {}).constructor as new (...parts: string[]) => SoundCode;

/** Runs an agent's Web Audio code and turns what it plays into a WAV. */
export async function synthesize(
  slug: string,
  code: string,
  dur: number,
): Promise<{ wav: string; peak: number }> {
  const context = new OfflineAudioContext(2, Math.ceil(SAMPLE_RATE * dur), SAMPLE_RATE);
  const random = createRandom(RANDOM_SEED);

  const load = async (name: string) => {
    const response = await fetch(`/media/${slug}/${encodeURIComponent(name)}`);
    return context.decodeAudioData(await response.arrayBuffer());
  };
  const noise = (seconds = 1) => {
    const buffer = context.createBuffer(1, SAMPLE_RATE * seconds, SAMPLE_RATE);
    buffer.getChannelData(0).forEach((_, index, samples) => {
      samples[index] = random() * 2 - 1;
    });
    return new AudioBufferSourceNode(context, { buffer });
  };

  const run = new AsyncFunction("ctx", "dur", "out", "random", "load", "noise", code);
  await run(context, dur, context.destination, random, load, noise);
  const rendered = await context.startRendering();
  const channels = [rendered.getChannelData(0), rendered.getChannelData(1)] as const;

  const peak = Math.max(...channels.map(findPeak));
  if (!(peak > SILENCE)) {
    throw new Error("the code ran but made no sound: connect nodes to `out` and start them");
  }
  const gain = peak > 1 ? HEADROOM / peak : 1;
  return { wav: toBase64(encodeWav(channels, SAMPLE_RATE, gain)), peak };
}

const findPeak = (samples: Float32Array): number =>
  samples.reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);
