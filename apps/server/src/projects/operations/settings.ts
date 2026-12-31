import { requireFps, requireNumber, requireSize, snapToFrame } from "../values.ts";
import type { Handlers } from "./handler.ts";

export const settingsHandlers: Handlers<"updateProject"> = {
  updateProject({ project: { data } }, { patch }) {
    if (patch.name) data.name = String(patch.name);
    if (patch.width) data.width = requireSize(patch.width);
    if (patch.height) data.height = requireSize(patch.height);
    if (patch.background) data.background = String(patch.background);
    if (patch.fps) {
      data.fps = requireFps(patch.fps);
      for (const clip of data.clips) {
        clip.start = snapToFrame(clip.start, data.fps);
        clip.dur = Math.max(1 / data.fps, snapToFrame(clip.dur, data.fps));
      }
    }
    if (patch.markers) {
      data.markers = patch.markers.map(({ t, label }) => ({
        t: snapToFrame(requireNumber(t, "marker t", 0), data.fps),
        label: String(label || ""),
      }));
    }
  },
};
