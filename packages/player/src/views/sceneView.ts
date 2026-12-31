import type {} from "../runtime/globals.ts";
import { createElement } from "../dom.ts";
import { whenLoaded, type CreateView } from "./view.ts";

const FRAME_CSS =
  "position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:transparent;pointer-events:none;color-scheme:normal";

/** A scene runs in its own page, whose clock we hold. */
export const createSceneView: CreateView = ({ project, snapshot }, clip, parent) => {
  const frame = createElement("iframe", FRAME_CSS);
  const runtime = () => frame.contentWindow?.__cutroomScene;
  const ready = whenLoaded(frame).then(() => {
    const scene = runtime();
    if (!scene) throw new Error("scene did not load");
    return scene.ready;
  });

  const query = new URLSearchParams({ rev: project.scenes[clip.src ?? ""]?.hash ?? "" });
  if (snapshot) query.set("snap", snapshot);
  frame.src = `/media/${project.slug}/__scene.${clip.id}.html?${query}`;
  parent.append(frame);

  let sourceDuration: number | undefined;
  let lastTime: number | undefined;
  return {
    element: frame,
    frame,
    ready,
    sceneRuntime: runtime,
    draw(current, { sourceTime }) {
      const scene = runtime();
      if (!scene) return;
      const duration = current.dur * (current.speed || 1) + (current.in || 0);
      if (duration !== sourceDuration) {
        sourceDuration = duration;
        lastTime = undefined;
        scene.configure({ dur: duration });
      }
      if (sourceTime === lastTime) return;
      lastTime = sourceTime;
      return scene.seek(sourceTime);
    },
  };
};
