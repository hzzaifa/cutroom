import type { StylePatch } from "@cutroom/contracts/operations";
import type { Reveal, TextStyle } from "@cutroom/contracts/project";
import { changeLive } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import type { ClipEditor } from "./clipPane.ts";
import {
  colorField,
  fieldGrid,
  numberField,
  section,
  selectField,
  textArea,
  type NumberFieldOptions,
} from "./fields.ts";

const SYSTEM_FONTS = ["Helvetica Neue", "Georgia", "Menlo", "Avenir Next", "Futura", "Didot"];

/** The width of a text without one, as a share of the frame. The player uses the same. */
const DEFAULT_WIDTH = 0.84;

export function textSection({ clip, current, set }: ClipEditor): HTMLElement {
  const style = clip.style ?? {};
  const setStyle = (patch: StylePatch) =>
    void changeLive(
      { op: "updateClip", id: clip.id, patch: { style: patch } },
      { key: `${clip.id}-style-${Object.keys(patch)}`, label: "Text style" },
    );
  const styleNumber = (
    name: "size" | "weight" | "lineHeight" | "letterSpacing",
    fallback: number,
    options: Omit<NumberFieldOptions, "get" | "set">,
  ) =>
    numberField({
      ...options,
      get: () => current().style?.[name] ?? fallback,
      set: (value) => setStyle({ [name]: value }),
    });

  return section(
    "Text",
    fieldGrid(
      h(
        "div",
        { class: "wide" },
        textArea("Text", clip.text ?? "", (text) => set({ text })),
      ),
      selectField({
        label: "Font",
        options: listFonts(style),
        value: style.font || "Inter",
        set: (font) => setStyle({ font }),
        isWide: true,
      }),
      styleNumber("size", 96, { label: "Size", step: 2, min: 4 }),
      styleNumber("weight", 700, { label: "Weight", step: 100, min: 100, max: 900 }),
      styleNumber("lineHeight", 1.08, { label: "Line", step: 0.02, min: 0.5 }),
      styleNumber("letterSpacing", -0.02, { label: "Spacing", step: 0.005 }),
      selectField({
        label: "Align",
        options: ["left", "center", "right"],
        value: style.align || "center",
        set: (align) => setStyle({ align }),
      }),
      numberField({
        label: "Width",
        step: 10,
        min: 20,
        get: () => current().w || Math.round(editor.project.width * DEFAULT_WIDTH),
        set: (w) => set({ w }),
      }),
      colorField("Color", style.color || "#ffffff", (color) => setStyle({ color })),
      colorField("Behind", style.bg || "", (bg) => setStyle({ bg: bg || null })),
      selectField({
        label: "Appear by",
        options: [
          ["", "All at once"],
          ["words", "Word"],
          ["letters", "Letter"],
          ["type", "Typing"],
        ],
        value: clip.reveal?.by ?? "",
        set: (by) => set({ reveal: by ? { by: by as Reveal["by"] } : null }),
        isWide: true,
      }),
    ),
  );
}

function listFonts({ font = "Inter" }: TextStyle): string[] {
  const imported = editor.project.assets
    .filter(({ kind }) => kind === "font")
    .map(({ family = "" }) => family);
  return [...new Set([font, "Inter", ...imported, ...SYSTEM_FONTS])];
}
