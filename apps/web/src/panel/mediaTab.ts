import type { ClipInput } from "@cutroom/contracts/operations";
import type { Asset } from "@cutroom/contracts/project";
import { addClip, run, uploadFiles } from "../editor/actions.ts";
import { change } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { emptyState } from "./emptyState.ts";
import { itemImage, panelItem } from "./panelItem.ts";

const ACCEPTED_FILES = "video/*,audio/*,image/*,.woff2,.woff,.ttf,.otf";

export function mediaTab(): Child[] {
  const { assets } = editor.project;
  const picker = h("input", {
    type: "file",
    multiple: true,
    hidden: true,
    accept: ACCEPTED_FILES,
    onchange: () => void uploadFiles(picker.files ?? []),
  });
  return [
    h(
      "div",
      { class: "row" },
      h("button", { class: "button", onclick: () => picker.click() }, "Import files"),
      picker,
    ),
    assets.map(assetItem),
    !assets.length && emptyState("media", "Drop files here"),
  ];
}

function assetItem(asset: Asset): HTMLElement {
  const { slug, clips } = editor.project;
  /* A font may be used in any scene. */
  const isUsed = asset.kind === "font" || clips.some((clip) => clip.asset === asset.id);
  const clip: ClipInput | null =
    asset.kind === "font" ? null : { type: asset.kind, asset: asset.id };
  return panelItem({
    picture:
      asset.kind === "image"
        ? itemImage(`/media/${slug}/${encodeURIComponent(asset.file ?? "")}`)
        : asset.kind,
    name: asset.name,
    details: describeAsset(asset),
    clip,
    add: clip ? run(() => addClip(clip)) : undefined,
    menu: [
      !isUsed && [
        "Delete",
        () => change({ op: "deleteAsset", id: asset.id }, { label: "Delete media" }),
      ],
    ],
  });
}

function describeAsset({ kind, family, dur, w, h: height }: Asset): string {
  if (kind === "font") return family ?? "";
  const length = dur ? `${dur.toFixed(1)} s` : "";
  const size = w ? `${w} × ${height}` : "";
  return [length, size].filter(Boolean).join(", ");
}
