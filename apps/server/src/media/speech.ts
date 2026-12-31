/** Finds the words in a recording with what the Mac brings along. Nothing leaves the computer. */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SpokenWord } from "@cutroom/contracts/project";
import { hash } from "../projects/values.ts";

const run = promisify(execFile);

const SOURCE = path.join(import.meta.dirname, "../../native/speech.swift");
const MAX_OUTPUT = 1 << 26;

const OTHER_WAY =
  "Pass words with their times instead, for example from the tool that made the voice.";

let building: Promise<string> | undefined;

/** The desktop app brings the finished program. From the repo it is built once. */
function findProgram(): Promise<string> {
  const bundled = process.env.CUTROOM_SPEECH;
  if (bundled) return Promise.resolve(bundled);
  building ??= build().catch((error: unknown) => {
    building = undefined;
    throw error;
  });
  return building;
}

async function build(): Promise<string> {
  const folder = path.join(os.homedir(), "Library", "Caches", "Cutroom");
  const program = path.join(folder, `speech-${hash(fs.readFileSync(SOURCE, "utf8"))}`);
  if (fs.existsSync(program)) return program;
  fs.mkdirSync(folder, { recursive: true });
  const partial = `${program}.${process.pid}`;
  await run("swiftc", ["-parse-as-library", "-O", SOURCE, "-o", partial]);
  fs.renameSync(partial, program);
  return program;
}

/** One entry for each word: some come in pairs, and a full stop may come by itself. */
export function tidyWords(heard: SpokenWord[]): SpokenWord[] {
  const words: SpokenWord[] = [];
  for (const { t, end, word } of heard) {
    const last = words.at(-1);
    if (last && !/[\p{L}\p{N}]/u.test(word)) {
      last.word += word;
      continue;
    }
    const parts = word.split(/\s+/);
    const letters = parts.join("").length;
    let from = t;
    for (const part of parts) {
      const to = from + ((end - t) * part.length) / letters;
      words.push({ t: from, end: to, word: part });
      from = to;
    }
  }
  return words;
}

export async function recogniseSpeech(file: string, language: string): Promise<SpokenWord[]> {
  if (process.platform !== "darwin") {
    throw new Error(`Recognising speech only works on a Mac. ${OTHER_WAY}`);
  }
  try {
    const program = await findProgram();
    const { stdout } = await run(program, [file, language], { maxBuffer: MAX_OUTPUT });
    return tidyWords(JSON.parse(stdout) as SpokenWord[]);
  } catch (error) {
    const { stderr, message, code } = error as Error & { stderr?: string; code?: unknown };
    if (code === "ENOENT") {
      throw new Error(`This copy of Cutroom can't recognise speech. ${OTHER_WAY}`, {
        cause: error,
      });
    }
    throw new Error(`${stderr?.trim() || message} ${OTHER_WAY}`, { cause: error });
  }
}
