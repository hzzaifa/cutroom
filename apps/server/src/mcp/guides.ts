import fs from "node:fs";
import path from "node:path";

export const GUIDE_TOPICS = [
  "start",
  "craft",
  "scenes",
  "clips",
  "motion",
  "timing",
  "sound",
  "films",
] as const satisfies string[];

export type GuideTopic = (typeof GUIDE_TOPICS)[number];

/** Guides are Markdown files next to this code, so that they can be read and edited as such. */
export function readGuide(topic: GuideTopic): string {
  if (!GUIDE_TOPICS.includes(topic)) throw new Error(`Topics: ${GUIDE_TOPICS.join(", ")}`);
  return fs.readFileSync(path.join(import.meta.dirname, "guides", `${topic}.md`), "utf8");
}
