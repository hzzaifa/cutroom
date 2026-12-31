import type { SpokenWord } from "@cutroom/contracts/project";
import { expect, test } from "vitest";
import { alignScript } from "./alignScript.ts";
import { tidyWords } from "./speech.ts";
import { BEAT_SAMPLE_RATE, findBeats } from "./findBeats.ts";

const heard = (...words: string[]): SpokenWord[] =>
  words.map((word, index) => ({ t: index, end: index + 0.8, word }));

test("the script's spelling gets the recording's times", () => {
  const words = alignScript("At Parameter Labs, today.", heard("at", "perimeter", "labs", "today"));
  expect(words.map(({ word }) => word)).toEqual(["At", "Parameter", "Labs,", "today."]);
  expect(words.map(({ t }) => t)).toEqual([0, 1, 2, 3]);
});

test("words that weren't heard fit between their neighbours, and extra ones are left out", () => {
  const words = alignScript("one two three", heard("one", "um", "three"));
  expect(words.map(({ word }) => word)).toEqual(["one", "two", "three"]);
  expect(words[1]?.t).toBeGreaterThanOrEqual(0.8);
  expect(words[1]?.end).toBeLessThanOrEqual(2);
});

test("each word stands by itself, with its full stop", () => {
  const words = tidyWords(heard("Microsoft Office", ".", "Yes"));
  expect(words.map(({ word }) => word)).toEqual(["Microsoft", "Office.", "Yes"]);
  expect(words[1]?.end).toBeCloseTo(0.8);
});

test("a steady click has a tempo, and noise has none", () => {
  const seconds = 12;
  const clicks = new Int16Array(BEAT_SAMPLE_RATE * seconds);
  for (let beat = 0; beat < seconds * 2; beat++) {
    const at = Math.round((beat / 2) * BEAT_SAMPLE_RATE);
    for (let index = 0; index < 400; index++) {
      clicks[at + index] = 20_000 * Math.sin(index / 3) * Math.exp(-index / 90);
    }
  }
  const { bpm, beats } = findBeats(clicks);
  expect(bpm).toBeCloseTo(120, 0);
  expect(beats[4]).toBeCloseTo(2, 1);
  expect(findBeats(new Int16Array(BEAT_SAMPLE_RATE * 4)).bpm).toBe(0);
});
