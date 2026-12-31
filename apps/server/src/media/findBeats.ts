/** Finds the tempo, the beats and the loudest hits of a piece of music. */

export const BEAT_SAMPLE_RATE = 11_025;
const HOP = 110;
const HOPS_PER_SECOND = BEAT_SAMPLE_RATE / HOP;
const SLOWEST = 60;
const FASTEST = 180;
/** What people clap to when a tempo could be read twice as fast or slow. */
const LIKELY_TEMPO = 115;
const MAX_HITS = 24;
const HIT_DISTANCE = 0.12;

export interface Beats {
  /** 0 when there is no steady beat. */
  bpm: number;
  /** Seconds of the file. */
  beats: number[];
  /** The hardest hits, in order of time. */
  hits: number[];
}

export function findBeats(samples: Int16Array): Beats {
  const onsets = measureOnsets(samples);
  const { period, strength } = findPeriod(onsets);
  const hits = findHits(onsets);
  if (strength < 0.1) return { bpm: 0, beats: [], hits };
  const beats = placeBeats(onsets, period);
  return { bpm: Math.round((60 / (period / HOPS_PER_SECOND)) * 10) / 10, beats, hits };
}

const round = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/** How much louder each hundredth of a second is than the one before. */
function measureOnsets(samples: Int16Array): Float64Array {
  const count = Math.floor(samples.length / HOP);
  const loudness = new Float64Array(count);
  for (let index = 0; index < count; index++) {
    let energy = 0;
    for (const sample of samples.subarray(index * HOP, (index + 1) * HOP)) energy += sample ** 2;
    loudness[index] = Math.log10(1 + energy / HOP / 1e4);
  }
  return loudness.map((value, index) => {
    const before = Math.min(loudness[index - 1] ?? value, loudness[index - 2] ?? value);
    return Math.max(0, value - before);
  });
}

function findPeriod(onsets: Float64Array): { period: number; strength: number } {
  const mean = onsets.reduce((sum, value) => sum + value, 0) / (onsets.length || 1);
  const centred = onsets.map((value) => value - mean);
  const power = centred.reduce((sum, value) => sum + value ** 2, 0) || 1;
  const similarity = (lag: number) => {
    let sum = 0;
    for (let index = lag; index < centred.length; index++) {
      sum += (centred[index] ?? 0) * (centred[index - lag] ?? 0);
    }
    return sum / power;
  };
  /* A multiple of the beat has to fit as well, which also makes the tempo exact. */
  const between = (lag: number) => {
    const low = Math.floor(lag);
    return similarity(low) * (low + 1 - lag) + similarity(low + 1) * (lag - low);
  };
  let best = { period: 0, strength: 0, score: 0 };
  const from = (60 / FASTEST) * HOPS_PER_SECOND;
  const to = (60 / SLOWEST) * HOPS_PER_SECOND;
  for (let period = from; period <= to; period += 0.1) {
    const strength = (between(period) + between(period * 2) + between(period * 4)) / 3;
    const octaves = Math.log2(((60 / period) * HOPS_PER_SECOND) / LIKELY_TEMPO);
    const score = strength * Math.exp(-0.5 * octaves ** 2);
    if (score > best.score) best = { period, strength, score };
  }
  return best;
}

/** Follows the beat through the file, so that a small error in the tempo doesn't add up. */
function placeBeats(onsets: Float64Array, period: number): number[] {
  const reach = Math.round(period * 0.12);
  let phase = 0;
  let best = -1;
  for (let offset = 0; offset < period; offset++) {
    let sum = 0;
    for (let at = offset; at < onsets.length; at += period) sum += onsets[Math.round(at)] ?? 0;
    if (sum > best) [best, phase] = [sum, offset];
  }
  const beats: number[] = [];
  for (let at = phase; at < onsets.length; at += period) {
    let strongest = Math.round(at);
    for (let near = Math.round(at) - reach; near <= at + reach; near++) {
      if ((onsets[near] ?? 0) > (onsets[strongest] ?? 0)) strongest = near;
    }
    at += (strongest - at) * 0.3;
    beats.push(round(Math.max(0, at) / HOPS_PER_SECOND));
  }
  return beats;
}

function findHits(onsets: Float64Array): number[] {
  const ordered = [...onsets.keys()].toSorted((a, b) => (onsets[b] ?? 0) - (onsets[a] ?? 0));
  const hits: number[] = [];
  for (const index of ordered) {
    if (hits.length === MAX_HITS || !onsets[index]) break;
    const time = index / HOPS_PER_SECOND;
    if (hits.every((other) => Math.abs(other - time) > HIT_DISTANCE)) hits.push(time);
  }
  return hits.map(round).toSorted((a, b) => a - b);
}
