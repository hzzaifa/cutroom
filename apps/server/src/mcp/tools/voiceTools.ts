import { momentsOf, wordsOnTimeline } from "@cutroom/contracts/moments";
import type { ClipInput } from "@cutroom/contracts/operations";
import type { Asset, Clip, SpokenWord, TextStyle } from "@cutroom/contracts/project";
import type { Cutroom } from "../../cutroom.ts";
import { alignScript } from "../../media/alignScript.ts";
import { getAudio, mediaFile } from "../../media/derivedMedia.ts";
import { runTool } from "../../media/ffmpeg.ts";
import { BEAT_SAMPLE_RATE, findBeats } from "../../media/findBeats.ts";
import { recogniseSpeech } from "../../media/speech.ts";
import { splitPhrases, type Phrase } from "../../projects/captions.ts";
import { findTrack } from "../../projects/clipPlacement.ts";
import { findAsset } from "../../projects/openProject.ts";
import { requireNumber } from "../../projects/values.ts";
import { anyObject, choice, flag, listOf, number, object, optional, text } from "../schema.ts";
import { defineTool, projectField, resolveProject } from "../tool.ts";

const CAPTION_TRACK = "Captions";
const DEFAULT_WORDS = 4;
/** Captions stay through a silence shorter than this, in seconds, so that they don't flicker. */
const HOLD = 0.6;
const LINGER = 0.2;
/** Silences worth telling about, in seconds. */
const LONG_PAUSE = 0.35;

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

function findSource({ store }: Cutroom, slug: string, reference: string) {
  const { data } = store.get(slug);
  const clip = data.clips.find(({ id }) => id === reference);
  const asset = findAsset(data, clip?.asset ?? reference);
  const hasSound = asset?.kind === "audio" || (asset?.kind === "video" && asset.hasAudio);
  if (!asset || !hasSound) throw new Error(`"${reference}" is not a sound, or a clip with sound.`);
  return { clip, asset };
}

/** Seconds of the file as seconds of the timeline, when a clip was asked for. */
const toTimeline =
  (clip: Clip | undefined) =>
  (time: number): number =>
    clip ? clip.start + (time - (clip.in ?? 0)) / (clip.speed ?? 1) : time;

const isHeard = (clip: Clip | undefined, time: number): boolean =>
  !clip || (time >= clip.start && time < clip.start + clip.dur);

function checkWords(words: SpokenWord[]): SpokenWord[] {
  return words
    .map(({ t, end, word }) => ({
      t: requireNumber(t, "words t", 0),
      end: requireNumber(end, "words end", t),
      word: String(word).trim(),
    }))
    .filter(({ word }) => word)
    .toSorted((a, b) => a.t - b.t);
}

function describeWords(words: SpokenWord[], clip: Clip | undefined) {
  const at = toTimeline(clip);
  const heard = words
    .map(({ t, end, word }) => ({ t: at(t), end: at(end), word }))
    .filter(({ t }) => isHeard(clip, t));
  const pauses = heard.flatMap(({ end }, index) => {
    const next = heard[index + 1];
    return next && next.t - end > LONG_PAUSE ? `${round(end)}-${round(next.t)}` : [];
  });
  return {
    seconds: clip ? "of the timeline" : "of the file",
    words: heard.map(({ t, word }) => `${round(t)} ${word}`).join(" | "),
    end: round(heard.at(-1)?.end ?? 0),
    pauses,
  };
}

async function readSamples(dir: string, asset: Asset): Promise<Int16Array> {
  const pcm = await runTool("ffmpeg", [
    ...["-v", "error", "-i", mediaFile({ dir }, asset), "-vn"],
    ...["-ac", "1", "-ar", String(BEAT_SAMPLE_RATE), "-f", "s16le", "-"],
  ]);
  return new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.length & ~1)));
}

/** Each caption lasts until the next one, unless there is a silence between them. */
function captionTimes(
  { t, end }: Phrase,
  next: Phrase | undefined,
  fps: number,
): { start: number; dur: number } {
  /* Whole frames, or two captions could share one and not fit on their track. */
  const toFrame = (time: number) => Math.floor(time * fps + 1e-3) / fps;
  const until = next && next.t - end < HOLD ? next.t : end + LINGER;
  return { start: toFrame(t), dur: Math.max(1 / fps, toFrame(until) - toFrame(t)) };
}

export const voiceTools = [
  defineTool({
    name: "listen",
    description:
      "Hear a recording. words: every word with its time, found on this computer, for cutting speech and for captions. beats: tempo, beats and the hardest hits of music.",
    fields: {
      project: projectField,
      source: text(
        "Sound or video by name, or a clip id. With a clip id, times are on the timeline.",
      ),
      for: optional(choice("Default words", ["words", "beats"])),
      script: optional(
        text(
          "What is said, if you know it. The words come out spelled like this, with their times.",
        ),
      ),
      language: optional(text("Default en-US")),
      words: optional(
        listOf(
          object({ t: number("Seconds of the file"), end: number("Seconds"), word: text("Word") }),
          "The times, when the tool that made the voice gave them to you",
        ),
      ),
    },
    async run(cutroom, { project, source, for: wanted, script, language, words: given }) {
      const slug = resolveProject(cutroom, project);
      const { dir } = cutroom.store.get(slug);
      const { clip, asset } = findSource(cutroom, slug, source);
      if (wanted === "beats") {
        const { bpm, beats, hits } = findBeats(await readSamples(dir, asset));
        const at = toTimeline(clip);
        const list = (times: number[]) =>
          times
            .map(at)
            .filter((time) => isHeard(clip, time))
            .map((time) => round(time));
        return {
          bpm: bpm * (clip?.speed ?? 1) || "no steady beat",
          beats: list(beats),
          hits: list(hits),
        };
      }

      if (asset.words && !given && !script && !language) return describeWords(asset.words, clip);
      let words = given && checkWords(given);
      if (!words) {
        const heard = await recogniseSpeech(await getAudio({ dir }, asset), language ?? "en-US");
        words = script ? alignScript(script, heard) : heard;
      }
      if (!words.length) return { words: "", note: "Nobody speaks in it." };
      cutroom.store.commit(slug, [{ op: "updateAsset", id: asset.id, patch: { words } }], {
        by: "agent",
        label: `Words of ${asset.name}`,
      });
      return describeWords(words, clip);
    },
  }),

  defineTool({
    name: "add_captions",
    description:
      "Put what is said on screen, word by word with the voice, as text clips on their own track. Call listen for each voice first.",
    fields: {
      project: projectField,
      maxWords: optional(number(`Most words at once, default ${DEFAULT_WORDS}`)),
      style: optional(anyObject<TextStyle>("Text style, on top of white, bold and centred")),
      y: optional(number("Pixels below the centre")),
      set: optional(anyObject<ClipInput>("Other clip fields for all of them, e.g. w or enter")),
      replace: optional(flag("Remove the captions that are there now")),
    },
    run(cutroom, { project, maxWords = DEFAULT_WORDS, style, y, set, replace }) {
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const { data } = store.get(slug);
      const words = wordsOnTimeline(data);
      if (!words.length) throw new Error("No words are known yet. Call listen on the voice first.");
      const track = findTrack(data, CAPTION_TRACK);
      const old = data.clips.filter((clip) => track && clip.track === track.id);
      if (old.length && !replace) {
        throw new Error(
          `There are ${old.length} captions, and the person may have changed them. Pass replace: true to make them again.`,
        );
      }
      const { width, height } = data;
      const isWide = width > height;
      const phrases = splitPhrases(words, Math.max(1, Math.round(maxWords)));
      const clips = phrases.map((phrase, index): ClipInput => ({
        type: "text",
        track: CAPTION_TRACK,
        text: phrase.text,
        ...captionTimes(phrase, phrases[index + 1], data.fps),
        w: Math.round(width * 0.8),
        y: y ?? Math.round(height * (isWide ? 0.36 : 0.2)),
        reveal: { by: "voice" },
        ...set,
        style: {
          size: Math.round(isWide ? height * 0.055 : width * 0.068),
          weight: 700,
          color: "#ffffff",
          align: "center",
          lineHeight: 1.15,
          ...style,
        },
      }));
      store.commit(
        slug,
        [
          ...(track ? [] : [{ op: "addTrack" as const, name: CAPTION_TRACK, index: 0 }]),
          ...(old.length ? [{ op: "deleteClips" as const, ids: old.map(({ id }) => id) }] : []),
          ...clips.map((clip) => ({ op: "addClip" as const, clip })),
        ],
        { by: "agent", label: "Captions" },
      );
      return {
        captions: phrases.map((phrase) => `${round(phrase.t)} ${phrase.text}`),
        track: CAPTION_TRACK,
      };
    },
  }),

  defineTool({
    name: "get_cues",
    description:
      "What scene.cue and scene.said find in a clip: markers and spoken words, in seconds of the scene.",
    fields: { project: projectField, clip: text("Clip id") },
    isReadOnly: true,
    run(cutroom, { project, clip: id }) {
      const { data } = cutroom.store.get(resolveProject(cutroom, project));
      const clip = data.clips.find((other) => other.id === id);
      if (!clip) throw new Error(`No clip "${id}".`);
      const { cues, words } = momentsOf(data, clip);
      return { cues, words: words.map(({ t, word }) => `${round(t)} ${word}`).join(" | ") };
    },
  }),
];
