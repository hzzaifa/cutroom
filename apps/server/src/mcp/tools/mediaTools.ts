import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Cutroom } from "../../cutroom.ts";
import { slugify } from "../../projects/values.ts";
import { describeAsset, describeClip } from "../describe.ts";
import { number, optional, text } from "../schema.ts";
import { defineTool, projectField, resolveProject } from "../tool.ts";
import { clipField } from "./sceneTools.ts";

const MAX_SOUND_SECONDS = 300;

/** Runs the code, and imports the sound it makes together with that code. */
async function createSound(
  { store, preview, importer }: Cutroom,
  slug: string,
  sound: { name: string; code: string; dur: number },
) {
  const { wav, peak } = await preview.synthesize(slug, sound.code, sound.dur);
  const temporary = path.join(store.get(slug).dir, "cache", `sound-${crypto.randomUUID()}.wav`);
  fs.writeFileSync(temporary, wav);
  const { id } = await importer.importFile(slug, temporary, {
    name: `${slugify(sound.name)}.wav`,
    by: "agent",
    move: true,
  });
  const [asset] = store.commit(slug, [{ op: "updateAsset", id, patch: { code: sound.code } }], {
    by: "agent",
    key: `sound${id}`,
  });
  return { asset, peak };
}

export const mediaTools = [
  defineTool({
    name: "import_media",
    description:
      "Copy a file from this computer into the project: video, audio, image or font. A path to an .html film page links it live instead (guide: films). Then place it with add_clips.",
    fields: {
      project: projectField,
      path: text("Absolute path"),
      root: optional(
        text(
          "Only for .html: the folder its relative links stay inside. Default: the parent of the page's folder.",
        ),
      ),
    },
    async run(cutroom, { project, path: file, root }) {
      const slug = resolveProject(cutroom, project);
      const { asset, film, audio } = await cutroom.importer.importPath(slug, file, {
        by: "agent",
        root,
      });
      if (asset) return describeAsset(asset);
      return { film: film && describeAsset(film), audio: audio ? describeAsset(audio) : null };
    },
  }),

  defineTool({
    name: "write_sound",
    description:
      "Make a sound with Web Audio code and add it to the project (guide: sound). Pass clip to place it at once.",
    fields: {
      project: projectField,
      name: text("Short name"),
      code: text("JavaScript body using ctx, dur, out, random, noise, load"),
      dur: number(`Length in seconds, up to ${MAX_SOUND_SECONDS}`),
      clip: optional(clipField),
    },
    async run(cutroom, { project, clip, ...sound }) {
      if (!(sound.dur > 0 && sound.dur <= MAX_SOUND_SECONDS)) {
        throw new Error(`dur must be between 0 and ${MAX_SOUND_SECONDS} seconds.`);
      }
      const { store } = cutroom;
      const slug = resolveProject(cutroom, project);
      const { asset, peak } = await createSound(cutroom, slug, sound);
      const answer = {
        asset: asset.name,
        id: asset.id,
        peak: Number(peak.toFixed(3)),
        note: peak > 1 ? "It went over full scale, so it was turned down to fit." : undefined,
      };
      if (!clip) return answer;
      const [added] = store.commit(
        slug,
        [{ op: "addClip", clip: { ...clip, type: "audio", asset: asset.id } }],
        { by: "agent", label: `Sound ${sound.name}` },
      );
      return { ...answer, clip: describeClip(store.get(slug).data, added) };
    },
  }),
];
