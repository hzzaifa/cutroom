import type { SpokenWord } from "@cutroom/contracts/project";

const plain = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** From 0, the same word, to 1, nothing in common. */
function difference(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j] ?? 0;
      const change = diagonal + (a[i - 1] === b[j - 1] ? 0 : 1);
      row[j] = Math.min(change, above + 1, (row[j - 1] ?? 0) + 1);
      diagonal = above;
    }
  }
  return (row[b.length] ?? 0) / Math.max(a.length, b.length, 1);
}

const SKIP_COST = 0.6;
/** Words that differ more than this are not the same word heard wrong. */
const MAX_DIFFERENCE = 0.7;

/**
 * Gives each word of the script the time at which it was heard. Recognition spells names wrong, so
 * the words come from the script and only the times from the recording.
 */
export function alignScript(script: string, heard: SpokenWord[]): SpokenWord[] {
  const words = script.split(/\s+/).filter((word) => plain(word));
  if (!words.length || !heard.length) return [];
  const wanted = words.map(plain);
  const found = heard.map(({ word }) => plain(word));

  const width = found.length + 1;
  const costs = new Float64Array((wanted.length + 1) * width);
  const cost = (i: number, j: number) => costs[i * width + j] ?? Infinity;
  const pairCost = (i: number, j: number) => {
    const amount = difference(wanted[i - 1] ?? "", found[j - 1] ?? "");
    return amount > MAX_DIFFERENCE ? Infinity : amount;
  };
  for (let i = 0; i <= wanted.length; i++) {
    for (let j = 0; j <= found.length; j++) {
      if (!i || !j) {
        costs[i * width + j] = (i + j) * SKIP_COST;
        continue;
      }
      costs[i * width + j] = Math.min(
        cost(i - 1, j - 1) + pairCost(i, j),
        cost(i - 1, j) + SKIP_COST,
        cost(i, j - 1) + SKIP_COST,
      );
    }
  }

  const matches: (SpokenWord | undefined)[] = words.map(() => undefined);
  for (let i = wanted.length, j = found.length; i && j;) {
    if (cost(i, j) === cost(i - 1, j - 1) + pairCost(i, j)) matches[--i] = heard[--j];
    else if (cost(i, j) === cost(i - 1, j) + SKIP_COST) i--;
    else j--;
  }
  return fillGaps(words, matches, heard);
}

/** Words that weren't recognised share the time between their neighbours, long ones more of it. */
function fillGaps(
  words: string[],
  matches: (SpokenWord | undefined)[],
  heard: SpokenWord[],
): SpokenWord[] {
  const result: SpokenWord[] = [];
  for (let index = 0; index < words.length;) {
    const match = matches[index];
    if (match) {
      result.push({ ...match, word: words[index] ?? "" });
      index++;
      continue;
    }
    const next = matches.findIndex((other, position) => position > index && other);
    const last = next < 0 ? words.length : next;
    const from = result.at(-1)?.end ?? heard[0]?.t ?? 0;
    const to = Math.max(from, matches[last]?.t ?? heard.at(-1)?.end ?? from);
    const missing = words.slice(index, last);
    const letters = missing.join("").length;
    let time = from;
    for (const word of missing) {
      const end = time + ((to - from) * word.length) / letters;
      result.push({ t: time, end, word });
      time = end;
    }
    index = last;
  }
  return result;
}
