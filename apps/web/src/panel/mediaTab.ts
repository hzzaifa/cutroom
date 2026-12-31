import type { ClipInput } from "@cutroom/contracts/operations";
import type { Asset } from "@cutroom/contracts/project";
import { addClip, run, uploadFiles } from "../editor/actions.ts";
import { change } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { toast, toastError } from "../lib/toast.ts";
import { emptyState } from "./emptyState.ts";
import { itemImage, panelItem } from "./panelItem.ts";

const ACCEPTED_FILES = "video/*,audio/*,image/*,.woff2,.woff,.ttf,.otf";

export function mediaTab(redraw: () => void): Child[] {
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
    pathField(redraw),
    assets.map(assetItem),
    !assets.length && emptyState("media", "Drop files here"),
  ];
}

function pathField(redraw: () => void): HTMLElement {
  const field = h("input", {
    class: "path",
    placeholder: "Paste a file path",
    "aria-label": "Path to a file",
  });
  const submit = async () => {
    field.disabled = true;
    toast("Importing…");
    try {
      toast(`Imported ${await importPath(field.value)}`);
      field.value = "";
    } catch (error) {
      toastError(error);
    }
    field.disabled = false;
    field.blur();
    redraw();
  };
  field.onkeydown = ({ key }) => {
    if (key === "Enter" && field.value.trim()) void submit();
  };
  return field;
}

/** Resolves with the name of what was imported. A film goes on the timeline with its sound. */
async function importPath(path: string): Promise<string> {
  const { asset, film, audio } = await editor.api.importPath(path);
  if (!film) return asset?.name ?? path;
  const start = editor.project.duration;
  await addClip({ type: "film", asset: film.id, start });
  if (audio) await addClip({ type: "audio", asset: audio.id, start });
  return film.name;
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
