import type { KeyframeProperty } from "@cutroom/contracts/project";
import { applyOperations } from "../editor/project.ts";
import { h } from "../lib/dom.ts";
import { roundTo } from "../lib/time.ts";
import { findKeyframe, keyframedPatch, keyframeTime } from "../stage/keyframedPatch.ts";
import { currentValue } from "../stage/viewport.ts";
import { clipNumberField, type ClipEditor } from "./clipPane.ts";
import {
  fieldGrid,
  numberField,
  onRefresh,
  section,
  selectField,
  type NumberFieldOptions,
} from "./fields.ts";

const BLEND_MODES = ["normal", "multiply", "screen", "overlay", "difference", "lighten", "darken"];

const PERCENT = 100;

export function positionSection(editor: ClipEditor): HTMLElement {
  const { clip, current, set } = editor;
  /** `unit` is how much the field shows for 1. */
  const animatedField = (
    property: KeyframeProperty,
    options: Omit<NumberFieldOptions, "get" | "set">,
    unit = 1,
  ) =>
    numberField({
      ...options,
      get: () => currentValue(current(), property) * unit,
      set: (value) => set(keyframedPatch(current(), { [property]: value / unit }), property),
      extra: keyframeButton(editor, property),
    });

  return section(
    "Position",
    fieldGrid(
      animatedField("x", { label: "X" }),
      animatedField("y", { label: "Y" }),
      animatedField("scale", { label: "Scale", unit: "%", min: 0 }, PERCENT),
      animatedField("rotation", { label: "Turn", unit: "°" }),
      animatedField("opacity", { label: "Opacity", unit: "%", min: 0, max: 100 }, PERCENT),
      selectField({
        label: "Blend",
        options: BLEND_MODES,
        value: clip.blend || "normal",
        set: (blend) => set({ blend: blend === "normal" ? null : blend }),
      }),
      (clip.type === "image" || clip.type === "video") && [
        selectField({
          label: "Fit",
          options: ["contain", "cover"],
          value: clip.fit || "contain",
          set: (fit) => set({ fit: fit === "cover" ? "cover" : "contain" }),
        }),
        clipNumberField(editor, "radius", 0, { label: "Corner", min: 0 }),
      ],
    ),
  );
}

/** A diamond: outlined when the property has keyframes, filled when one is at the playhead. */
function keyframeButton({ current }: ClipEditor, property: KeyframeProperty): HTMLElement {
  const button = h("button", {
    title: "Keyframe at the playhead",
    onclick: () => void toggleKeyframe({ current }, property),
  });
  const refresh = () => {
    const hasKeyframes = Boolean(current().keyframes?.[property]?.length);
    button.className = "keyframe";
    button.classList.toggle("some", hasKeyframes);
    button.classList.toggle("here", findKeyframe(current(), property) >= 0);
  };
  refresh();
  onRefresh(refresh);
  return button;
}

async function toggleKeyframe(
  { current }: Pick<ClipEditor, "current">,
  property: KeyframeProperty,
): Promise<void> {
  const clip = current();
  const frames = clip.keyframes?.[property] ?? [];
  const index = findKeyframe(clip, property);
  const value = roundTo(currentValue(clip, property), 3);
  const changed =
    index < 0
      ? [...frames, { t: keyframeTime(clip), v: value }]
      : frames.filter((_, position) => position !== index);
  /* The clip keeps the value of its last keyframe when that goes away. */
  const kept = changed.length ? {} : { [property]: frames[0]?.v };
  await applyOperations(
    [
      {
        op: "updateClip",
        id: clip.id,
        patch: { keyframes: { [property]: changed }, ...kept },
      },
    ],
    { label: "Keyframe" },
  ).catch(() => {});
}
