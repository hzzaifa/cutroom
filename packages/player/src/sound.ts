import { findAudibleClips } from "@cutroom/contracts/audible";
import type { Clip, ProjectView } from "@cutroom/contracts/project";
import { valueAt } from "./keyframes.ts";
import { clamp } from "./math.ts";

const SAMPLE_RATE = 48_000;
/** Start with the sounds we have rather than wait longer than this, in milliseconds. */
const LOAD_TIMEOUT = 4000;
/** Room to schedule everything before it is due, in seconds. */
const START_DELAY = 0.06;

/** Plays the project's sound in the preview. Its clock is the master clock during playback. */
export class SoundPlayer {
  private context: AudioContext | undefined;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private sources: AudioBufferSourceNode[] = [];
  /** Identifies the latest start, so an older one that is still loading gives up. */
  private run: symbol | undefined;
  /** The audio clock's reading at the project's time zero. */
  private origin: number | undefined;

  async start(project: ProjectView, time: number): Promise<void> {
    const run = Symbol("run");
    this.run = run;
    const context = (this.context ??= new AudioContext({ sampleRate: SAMPLE_RATE }));
    const clips = findAudibleClips(project).filter((clip) => clip.start + clip.dur > time);
    const buffers = await Promise.race([
      Promise.all(clips.map((clip) => this.load(context, project, clip))),
      new Promise<null[]>((resolve) => {
        setTimeout(resolve, LOAD_TIMEOUT, []);
      }),
    ]);
    if (this.run !== run) return;
    await context.resume();
    if (this.run !== run) return;

    this.stopSources();
    const startsAt = context.currentTime + START_DELAY;
    this.origin = startsAt - time;
    clips.forEach((clip, index) => {
      const buffer = buffers[index];
      if (buffer) this.sources.push(playClip(context, clip, buffer, time, startsAt));
    });
  }

  /** The project time that is being heard, or null when nothing plays yet. */
  now(): number | null {
    if (this.origin === undefined || !this.context) return null;
    return this.context.currentTime - this.origin;
  }

  stop(): void {
    this.stopSources();
    this.run = undefined;
    this.origin = undefined;
  }

  private stopSources(): void {
    for (const source of this.sources) source.stop();
    this.sources = [];
  }

  private load(
    context: AudioContext,
    project: ProjectView,
    clip: Clip,
  ): Promise<AudioBuffer | null> {
    const id = clip.asset ?? "";
    let buffer = this.buffers.get(id);
    if (!buffer) {
      buffer = fetchAudio(context, `/audio/${project.slug}/${id}`).catch(() => {
        this.buffers.delete(id);
        return null;
      });
      this.buffers.set(id, buffer);
    }
    return buffer;
  }
}

async function fetchAudio(context: AudioContext, url: string): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No audio at ${url}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

function playClip(
  context: AudioContext,
  clip: Clip,
  buffer: AudioBuffer,
  time: number,
  startsAt: number,
): AudioBufferSourceNode {
  const speed = clip.speed || 1;
  const from = Math.max(time, clip.start);
  const end = clip.start + clip.dur;
  const toClock = (projectTime: number) => startsAt + projectTime - time;

  const source = new AudioBufferSourceNode(context, { buffer, playbackRate: speed });
  const gain = new GainNode(context);
  scheduleVolume(gain.gain, clip, from, toClock);
  [...toneFilters(context, clip), gain, context.destination].reduce<AudioNode>(
    (node, next) => node.connect(next),
    source,
  );
  source.start(toClock(from), (clip.in || 0) + (from - clip.start) * speed, (end - from) * speed);
  return source;
}

function toneFilters(context: AudioContext, { lowpass, highpass }: Clip): AudioNode[] {
  const filter = (type: BiquadFilterType, frequency: number) =>
    new BiquadFilterNode(context, { type, frequency });
  return [
    ...(lowpass ? [filter("lowpass", lowpass)] : []),
    ...(highpass ? [filter("highpass", highpass)] : []),
  ];
}

/** Steps in a second of a volume that has keyframes. */
const VOLUME_STEPS = 50;

function scheduleVolume(
  gain: AudioParam,
  clip: Clip,
  from: number,
  toClock: (time: number) => number,
): void {
  const { start, fadeIn = 0, fadeOut = 0 } = clip;
  const end = start + clip.dur;
  const volumeAt = (time: number) => {
    const rising = fadeIn ? clamp((time - start) / fadeIn) : 1;
    const falling = fadeOut ? clamp((end - time) / fadeOut) : 1;
    return Math.max(0, valueAt(clip, "volume", time - start)) * Math.min(rising, falling);
  };
  const corners = [start + fadeIn, end - fadeOut, end];
  if (clip.keyframes?.volume) {
    for (let time = from; time < end; time += 1 / VOLUME_STEPS) corners.push(time);
  }

  gain.setValueAtTime(volumeAt(from), toClock(from));
  for (const time of corners.filter((corner) => corner > from).toSorted((a, b) => a - b)) {
    gain.linearRampToValueAtTime(volumeAt(time), toClock(time));
  }
}
