import type { ClipInput, LayerEdit, StylePatch } from "@cutroom/contracts/operations";
import { describeLayers } from "@cutroom/scene/layers";
import type { Cutroom } from "../../cutroom.ts";
import { sceneFile } from "../../projects/projectFiles.ts";
import { anyObject, flag, listOf, number, object, optional, text } from "../schema.ts";
import { defineTool, formatProblems, projectField, resolveProject } from "../tool.ts";

export const clipField = anyObject<ClipInput>(
  'Clip fields, e.g. { "start": 0, "dur": 3, "x": 0, "y": -200, "enter": { "type": "rise" } }. See get_guide("clips").',
);

/** How far into a clip to look: entrances are over, and exits have not begun. */
const LOOK_AT = 0.6;

/** What the scene looks like now, and anything that went wrong. Sent back after every change. */
async function inspectScene({ store, preview }: Cutroom, slug: string, scene: string) {
  const clip = store.get(slug).data.clips.find(({ src }) => src === scene);
  if (!clip) return { note: "Not on the timeline yet: use add_clips." };
  try {
    const { layers, problems } = await preview.layersAt(
      slug,
      clip.id,
      clip.start + clip.dur * LOOK_AT,
    );
    return {
      clip: clip.id,
      problems: formatProblems(problems),
      layers: layers.map(({ n, name, text: words, rect }) => {
        const quote = words ? ` "${words.slice(0, 40)}"` : "";
        return `${n} ${name}${quote} [${rect.map(Math.round).join(",")}]`;
      }),
    };
  } catch (error) {
    return { clip: clip.id, problems: [`${clip.id}: ${(error as Error).message}`] };
  }
}

function requireScene({ store }: Cutroom, slug: string, name: string): string {
  const { scenes } = store.get(slug);
  const source = scenes[name];
  if (source === undefined) {
    throw new Error(`No scene "${name}". There are: ${Object.keys(scenes).join(", ") || "none"}.`);
  }
  return source;
}

interface TextEdit {
  old: string;
  new: string;
}

function replaceOnce(source: string, edit: TextEdit, index: number): string {
  const count = edit.old ? source.split(edit.old).length - 1 : 0;
  if (count !== 1) {
    throw new Error(
      `Edit ${index + 1}: the old text occurs ${count} times, it must occur once. Nothing was changed.`,
    );
  }
  return source.replace(edit.old, () => edit.new);
}

export const sceneTools = [
  defineTool({
    name: "write_scene",
    description:
      "Create or replace a scene: one shot, written as HTML. Pass clip to put it on the timeline in the same call. Returns the layers that were drawn and any errors.",
    fields: {
      project: projectField,
      name: text("Short name, letters, digits, - and _"),
      html: text('The scene. See get_guide("scenes").'),
      clip: optional(clipField),
    },
    async run(cutroom, { project, name, html, clip }) {
      const slug = resolveProject(cutroom, project);
      const addClip = clip
        ? [{ op: "addClip" as const, clip: { ...clip, type: "scene" as const, src: name } }]
        : [];
      cutroom.store.commit(slug, [{ op: "writeScene", name, html }, ...addClip], {
        by: "agent",
        label: `Scene ${name}`,
      });
      return { scene: name, ...(await inspectScene(cutroom, slug, name)) };
    },
  }),

  defineTool({
    name: "get_scene",
    description:
      "The source of a scene with its numbered layers. The person may have edited it by hand.",
    fields: { project: projectField, name: text("Scene name") },
    isReadOnly: true,
    run(cutroom, { project, name }) {
      const slug = resolveProject(cutroom, project);
      const html = requireScene(cutroom, slug, name);
      const file = sceneFile(cutroom.store.get(slug).dir, name);
      return { name, file, layers: describeLayers(html), html };
    },
  }),

  defineTool({
    name: "edit_scene",
    description:
      "Replace exact pieces of text in a scene's source. Each old text must occur exactly once.",
    fields: {
      project: projectField,
      name: text("Scene name"),
      edits: listOf(
        object({ old: text("Exact text now in the source"), new: text("What to put there") }),
        "Applied in order",
      ),
    },
    async run(cutroom, { project, name, edits }) {
      const slug = resolveProject(cutroom, project);
      const html = edits.reduce(replaceOnce, requireScene(cutroom, slug, name));
      cutroom.store.commit(slug, [{ op: "writeScene", name, html }], {
        by: "agent",
        label: `Edit ${name}`,
      });
      return { scene: name, ...(await inspectScene(cutroom, slug, name)) };
    },
  }),

  defineTool({
    name: "edit_layers",
    description:
      "Change text or styles of single elements in a scene by layer number (from get_scene or write_scene). Same thing the person does on the canvas.",
    fields: {
      project: projectField,
      scene: text("Scene name"),
      clip: optional(
        text(
          "Clip id. Needed to change words that come from a {{prop}}: they are stored on the clip.",
        ),
      ),
      layers: listOf(
        object({
          n: number("Layer number"),
          text: optional(text("New text")),
          style: optional(
            anyObject<StylePatch>(
              'CSS, e.g. { "color": "#fff", "animationDelay": ".4s" }. null removes.',
            ),
          ),
          remove: optional(flag("Delete the element (numbers after it shift)")),
        }),
      ),
    },
    async run(cutroom, { project, scene, clip, layers }) {
      const slug = resolveProject(cutroom, project);
      const operations = layers.map(({ n, ...edit }: { n: number } & LayerEdit) => ({
        op: "editLayer" as const,
        scene,
        clip,
        n,
        ...edit,
      }));
      cutroom.store.commit(slug, operations, { by: "agent", label: `Edit ${scene}` });
      return inspectScene(cutroom, slug, scene);
    },
  }),
];
