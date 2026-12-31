import type { SpokenWord } from "@cutroom/contracts/project";

export interface Phrase {
  t: number;
  end: number;
  text: string;
}

/** A silence this long ends a phrase, in seconds. */
const PAUSE = 0.35;
/** A comma only ends a phrase that has this many words. */
const ENOUGH_WORDS = 3;

/** Splits what is said into short lines, at the places where a reader would breathe. */
export function splitPhrases(words: SpokenWord[], maxWords: number): Phrase[] {
  const phrases: SpokenWord[][] = [];
  let current: SpokenWord[] = [];
  words.forEach((word, index) => {
    current.push(word);
    const next = words[index + 1];
    const isEnd =
      !next ||
      current.length >= maxWords ||
      next.t - word.end > PAUSE ||
      /[.?!…]["”’)]*$/.test(word.word) ||
      (/[,;:]$/.test(word.word) && current.length >= ENOUGH_WORDS);
    if (!isEnd) return;
    phrases.push(current);
    current = [];
  });
  return phrases.map((phrase) => ({
    t: phrase[0]?.t ?? 0,
    end: phrase.at(-1)?.end ?? 0,
    text: phrase.map(({ word }) => word).join(" "),
  }));
}
