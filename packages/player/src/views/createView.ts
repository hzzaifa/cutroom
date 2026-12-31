import type { ClipType } from "@cutroom/contracts/project";
import { createFilmView } from "./filmView.ts";
import {
  createGroupView,
  createImageView,
  createPlateView,
  createShapeView,
  createVideoView,
} from "./mediaViews.ts";
import { createSceneView } from "./sceneView.ts";
import { createTextView } from "./textView.ts";
import type { CreateView } from "./view.ts";

const VIEWS: Record<Exclude<ClipType, "audio">, CreateView> = {
  scene: createSceneView,
  film: createFilmView,
  image: createImageView,
  shape: createShapeView,
  group: createGroupView,
  text: createTextView,
  video: (context, ...rest) =>
    (context.mode === "render" ? createPlateView : createVideoView)(context, ...rest),
};

export const createView: CreateView = (context, clip, ...rest) => {
  if (clip.type === "audio") throw new Error("Audio clips have no picture");
  return VIEWS[clip.type](context, clip, ...rest);
};
