import { editLayer } from "@cutroom/scene/editLayer";
import { findLayers, readBoundProp } from "@cutroom/scene/layers";
import { readProps } from "@cutroom/scene/props";
import { requireClip } from "../openProject.ts";
import type { EditContext, Handlers } from "./handler.ts";

function touchClipsOf({ project, touched }: EditContext, scene: string): void {
  for (const clip of project.data.clips) if (clip.src === scene) touched.add(clip.id);
}

export const sceneHandlers: Handlers<"writeScene" | "deleteScene" | "editLayer"> = {
  writeScene(context, { name, html }) {
    if (!/^[\w-]{1,60}$/.test(name)) {
      throw new Error("Scene names use letters, numbers, - and _.");
    }
    /* Throws when the block is broken, before anything is saved. */
    readProps(html);
    context.project.scenes[name] = html;
    touchClipsOf(context, name);
    return name;
  },

  deleteScene({ project }, { name }) {
    if (project.data.clips.some((clip) => clip.src === name)) {
      throw new Error("That scene is still on the timeline.");
    }
    delete project.scenes[name];
  },

  editLayer(context, { clip: clipId, scene, n, style, remove, ...edit }) {
    const { project } = context;
    const clip = clipId ? requireClip(project, clipId) : undefined;
    const name = clip?.src ?? scene ?? "";
    const source = project.scenes[name];
    if (source === undefined) throw new Error(`No scene called "${name}".`);

    let text = edit.text ?? null;
    const layer = findLayers(source)[n];
    const prop = text !== null && layer ? readBoundProp(source, layer) : null;
    if (clip && prop && text !== null) {
      /* The words come from a prop: change this clip, so that others using the scene keep theirs. */
      clip.props = { ...clip.props, [prop]: text };
      text = null;
    }
    if (text !== null || style || remove) {
      project.scenes[name] = editLayer(source, n, { text, style, remove });
    }
    touchClipsOf(context, name);
  },
};
