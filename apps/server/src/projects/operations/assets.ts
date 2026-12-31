import { findAsset } from "../openProject.ts";
import { createId } from "../values.ts";
import type { Handlers } from "./handler.ts";

export const assetHandlers: Handlers<"addAsset" | "updateAsset" | "deleteAsset"> = {
  addAsset({ project }, { asset: input }) {
    const asset = { id: createId("m"), ...input };
    project.data.assets.push(asset);
    return asset;
  },

  updateAsset({ project }, { id, patch }) {
    const asset = findAsset(project.data, id);
    if (!asset) throw new Error(`No media called "${id}".`);
    return Object.assign(asset, patch);
  },

  deleteAsset({ project: { data } }, { id }) {
    data.assets = data.assets.filter((asset) => asset.id !== id);
    data.clips = data.clips.filter((clip) => clip.asset !== id);
  },
};
