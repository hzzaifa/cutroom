import type { ClipPatch } from "@cutroom/contracts/operations";
import { TRANSITION_TYPES, type Clip, type TransitionType } from "@cutroom/contracts/project";
import { seek } from "../editor/playback.ts";
import { changeLive } from "../editor/project.ts";
import { findAsset, findClip } from "../editor/state.ts";
import { blurOnEnter, h, type Child } from "../lib/dom.ts";
import { toastError } from "../lib/toast.ts";
import { openCodeEditor } from "../stage/codeEditor.ts";
import {
  colorField,
  fieldGrid,
  numberField,
  section,
  selectField,
  type NumberFieldOptions,
} from "./fields.ts";
import { layerList } from "./layerList.ts";
import { positionSection } from "./positionSection.ts";
import { propsSection } from "./propsSection.ts";
import { textSection } from "./textSection.ts";

/** What the sections of the clip pane share. */
export interface ClipEditor {
  /** The clip as it was when the pane was drawn. */
  clip: Clip;
  /** The clip as it is now. */
  current(): Clip;
  /** Changes with the same key, or else the same fields, become one undo step. */
  set(patch: ClipPatch, key?: string): void;
}

export type NumericField = {
  [Name in keyof Clip]-?: NonNullable<Clip[Name]> extends number ? Name : never;
}[keyof Clip];

/** A field for one of the clip's own numbers. */
export const clipNumberField = (
  { current, set }: ClipEditor,
  name: NumericField,
  fallback: number,
  options: Omit<NumberFieldOptions, "get" | "set">,
): HTMLElement =>
  numberField({
    ...options,
    get: () => current()[name] ?? fallback,
    set: (value) => set({ [name]: value }),
  });

export function clipPane(clip: Clip): Child[] {
  const editor: ClipEditor = {
    clip,
    current: () => findClip(clip.id) ?? clip,
    set: (patch, key = String(Object.keys(patch))) =>
      void changeLive(
        { op: "updateClip", id: clip.id, patch },
        { key: clip.id + key, label: "Change clip" },
      ),
  };
  const isVisual = clip.type !== "audio";
  return [
    timingSection(editor),
    clip.type === "scene" && propsSection(editor),
    clip.type === "text" && textSection(editor),
    clip.type === "shape" && shapeSection(editor),
    isVisual && positionSection(editor),
    isVisual && transitionSection(editor),
    hasSound(clip) && soundSection(editor),
    clip.type === "scene" && layersSection(clip),
    clip.type === "film" && filmSections(editor),
  ];
}

const hasSound = ({ type, asset }: Clip): boolean =>
  type === "audio" || Boolean(findAsset(asset)?.hasAudio);

/** Clips that play a source, which can be trimmed at the start and sped up. */
const playsSource = ({ type }: Clip): boolean =>
  !["text", "image", "shape", "group"].includes(type);

function timingSection(editor: ClipEditor): HTMLElement {
  const { clip, set } = editor;
  const name = h("input", {
    value: clip.name,
    spellcheck: false,
    "aria-label": "Clip name",
    onchange: () => set({ name: name.value }),
    onkeydown: blurOnEnter,
  });
  return section(null, [
    h(
      "div",
      { class: "title" },
      h("span", { class: "dot", style: `--hue:var(--${clip.type})` }),
      name,
      h("span", { class: "dim" }, clip.type),
    ),
    fieldGrid(
      clipNumberField(editor, "start", 0, { label: "Start", unit: "s", step: 0.1, min: 0 }),
      clipNumberField(editor, "dur", 0, { label: "Length", unit: "s", step: 0.1, min: 0.01 }),
      playsSource(clip) && [
        clipNumberField(editor, "in", 0, {
          label: "Skip",
          unit: "s",
          title: "Seconds skipped at the start",
          step: 0.1,
          min: 0,
        }),
        clipNumberField(editor, "speed", 1, {
          label: "Speed",
          unit: "×",
          step: 0.05,
          min: 0.1,
          max: 10,
        }),
      ],
    ),
  ]);
}

const shapeSection = (editor: ClipEditor): HTMLElement =>
  section(
    "Shape",
    fieldGrid(
      clipNumberField(editor, "w", 400, { label: "W", min: 1, step: 5 }),
      clipNumberField(editor, "h", 400, { label: "H", min: 1, step: 5 }),
      clipNumberField(editor, "radius", 0, { label: "Corner", min: 0 }),
      colorField("Fill", editor.clip.fill || "#ffffff", (fill) => editor.set({ fill })),
    ),
  );

const DEFAULT_TRANSITION_SECONDS = 0.5;

function transitionSection({ clip, current, set }: ClipEditor): HTMLElement {
  const fields = (phase: "enter" | "exit", label: string) => [
    selectField({
      label,
      options: [["", "None"], ...TRANSITION_TYPES],
      value: clip[phase]?.type ?? "",
      set(value) {
        const type = value as TransitionType | "";
        const dur = current()[phase]?.dur || DEFAULT_TRANSITION_SECONDS;
        set({ [phase]: type ? { type, dur } : null });
      },
    }),
    numberField({
      label: "Lasts",
      unit: "s",
      title: `${label} length`,
      step: 0.05,
      min: 0.03,
      get: () => current()[phase]?.dur ?? DEFAULT_TRANSITION_SECONDS,
      set(dur) {
        const transition = current()[phase];
        if (transition) set({ [phase]: { ...transition, dur } });
      },
    }),
  ];
  return section("In and out", fieldGrid(fields("enter", "In"), fields("exit", "Out")));
}

function soundSection(editor: ClipEditor): HTMLElement {
  const { clip, current, set } = editor;
  return section(
    "Sound",
    fieldGrid(
      numberField({
        label: "Volume",
        unit: "%",
        min: 0,
        max: 400,
        get: () => (current().volume ?? 1) * 100,
        set: (percent) => set({ volume: percent / 100 }),
      }),
      selectField({
        label: "Muted",
        options: [
          ["", "No"],
          ["1", "Yes"],
        ],
        value: clip.muted ? "1" : "",
        set: (value) => set({ muted: value ? true : null }),
      }),
      clipNumberField(editor, "fadeIn", 0, { label: "Fade in", unit: "s", step: 0.05, min: 0 }),
      clipNumberField(editor, "fadeOut", 0, { label: "Fade out", unit: "s", step: 0.05, min: 0 }),
    ),
  );
}

function layersSection(clip: Clip): HTMLElement {
  const openCode = () => void openCodeEditor(clip.src ?? "").catch(toastError);
  return section("Layers", layerList(clip), h("button", { onclick: openCode }, "Edit code"));
}

function filmSections({ clip, current }: ClipEditor): Child[] {
  const film = findAsset(clip.asset);
  if (!film) return [];
  const moments = (film.marks ?? []).map(({ t, label }) => {
    const jump = () => {
      const { start, in: skipped = 0, speed = 1 } = current();
      seek(start + (t - skipped) / speed);
    };
    return h(
      "button",
      { class: "layer", onclick: jump },
      h("span", { class: "dim numeric" }, t.toFixed(2)),
      h("span", {}, label),
    );
  });
  return [
    section("Film page", h("div", { class: "dim file-path" }, `${film.root}/${film.page}`)),
    moments.length > 0 && section("Moments", moments),
  ];
}
