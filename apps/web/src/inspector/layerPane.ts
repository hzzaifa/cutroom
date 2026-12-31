import type { LayerEdit, StylePatch } from "@cutroom/contracts/operations";
import type { Clip } from "@cutroom/contracts/project";
import type { DrawnLayer } from "@cutroom/contracts/runtime";
import { changeLive } from "../editor/project.ts";
import { selectInScene } from "../editor/selection.ts";
import { editor } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { roundTo } from "../lib/time.ts";
import { readTranslate } from "../stage/stageDrags.ts";
import { layerElement, layersOf } from "../stage/viewport.ts";
import {
  colorField,
  fieldGrid,
  numberField,
  section,
  textArea,
  toHexColor,
  type NumberFieldOptions,
} from "./fields.ts";
import { layerList } from "./layerList.ts";

interface LayerEditor {
  layer: DrawnLayer;
  isSvg: boolean;
  /** The element's style as it is drawn now. The scene is loaded again after each change. */
  style(): CSSStyleDeclaration;
  translate(): [x: number, y: number];
  edit(change: LayerEdit, key: string): void;
  setStyle(style: StylePatch, key?: string): void;
}

/** The pane for a layer inside the open scene, or null when none is selected. */
export function layerPane(clip: Clip): Child[] | null {
  if (editor.openScene !== clip.id || !editor.layer) return null;
  const { n } = editor.layer;
  const layer = layersOf(clip).find((candidate) => candidate.n === n);
  const drawn = layerElement(clip, n);
  if (!layer || !drawn) return null;

  const element = () => layerElement(clip, n) ?? drawn;
  const edit: LayerEditor["edit"] = (change, key) =>
    void changeLive(
      { op: "editLayer", clip: clip.id, n, ...change },
      { key: `${clip.id}-layer-${n}-${key}`, label: change.style ? "Layer style" : "Text" },
    );
  const layerEditor: LayerEditor = {
    layer,
    isSvg: drawn.namespaceURI === "http://www.w3.org/2000/svg",
    style: () => getComputedStyle(element()),
    translate: () => readTranslate(element()),
    edit,
    setStyle: (style, key = String(Object.keys(style))) => edit({ style }, key),
  };
  return [
    titleSection(clip, layer),
    layer.text && !layerEditor.isSvg ? wordsSection(layerEditor, layer.text) : null,
    lookSection(layerEditor),
    layer.anims.length > 0 && animationSection(layerEditor),
    section("Layers", layerList(clip)),
  ];
}

/** A number that shows what was typed until the scene has caught up with it. */
function sticky(options: NumberFieldOptions): HTMLElement {
  let typed: number | undefined;
  return numberField({
    ...options,
    get: () => typed ?? options.get(),
    set(value) {
      typed = value;
      options.set(value);
    },
  });
}

const titleSection = (clip: Clip, layer: DrawnLayer): HTMLElement =>
  section(
    null,
    h(
      "div",
      { class: "title" },
      h(
        "button",
        { class: "dim", title: "Back to the clip", onclick: () => selectInScene(clip.id) },
        `${clip.name} ›`,
      ),
      h("b", {}, layer.name),
      h("span", { class: "grow" }),
      h("span", { class: "dim" }, layer.tag),
    ),
  );

function wordsSection({ style, edit, setStyle }: LayerEditor, text: string): HTMLElement {
  return section(
    "Text",
    fieldGrid(
      h(
        "div",
        { class: "wide" },
        textArea("Text", text, (value) => edit({ text: value }, "text")),
      ),
      sticky({
        label: "Size",
        min: 1,
        get: () => parseFloat(style().fontSize) || 0,
        set: (size) => setStyle({ fontSize: `${size}px` }),
      }),
      sticky({
        label: "Weight",
        step: 100,
        min: 100,
        max: 900,
        get: () => parseFloat(style().fontWeight) || 0,
        set: (fontWeight) => setStyle({ fontWeight }),
      }),
      colorField("Color", toHexColor(style().color), (color) => setStyle({ color })),
    ),
  );
}

const TRANSPARENT = "rgba(0, 0, 0, 0)";

function lookSection({ isSvg, style, translate, setStyle }: LayerEditor): HTMLElement {
  const { fill, backgroundColor } = style();
  /* Both halves are one CSS value, so remember the one that is not being changed. */
  const typed: { x?: number; y?: number } = {};
  const move = (change: { x?: number; y?: number }) => {
    Object.assign(typed, change);
    const [x, y] = translate();
    setStyle({ translate: `${typed.x ?? x}px ${typed.y ?? y}px` });
  };
  return section(
    "Look",
    fieldGrid(
      numberField({ label: "X", get: () => typed.x ?? translate()[0], set: (x) => move({ x }) }),
      numberField({ label: "Y", get: () => typed.y ?? translate()[1], set: (y) => move({ y }) }),
      isSvg
        ? colorField("Fill", fill === "none" ? "" : toHexColor(fill), (value) =>
            setStyle({ fill: value || "none" }),
          )
        : [
            colorField(
              "Behind",
              backgroundColor === TRANSPARENT ? "" : toHexColor(backgroundColor),
              (value) => setStyle({ backgroundColor: value || null }),
            ),
            sticky({
              label: "Corner",
              min: 0,
              get: () => parseFloat(style().borderTopLeftRadius) || 0,
              set: (radius) => setStyle({ borderRadius: `${radius}px` }),
            }),
          ],
    ),
  );
}

function animationSection({ layer, setStyle }: LayerEditor): HTMLElement {
  /* CSS keeps the times of all animations in one list, so each change writes the whole list. */
  const delays = layer.anims.map(({ delay }) => delay);
  const durations = layer.anims.map(({ dur }) => dur);
  const timeField = (
    label: string,
    property: "animationDelay" | "animationDuration",
    times: number[],
    index: number,
    min?: number,
  ) =>
    numberField({
      label,
      unit: "s",
      step: 0.02,
      min,
      get: () => times[index],
      set(value) {
        times[index] = value;
        setStyle({ [property]: times.map((time) => `${roundTo(time, 3)}s`).join(", ") });
      },
    });
  return section(
    "Animation",
    layer.anims.map(({ name }, index) => [
      h("div", { class: "label" }, name),
      fieldGrid(
        timeField("Starts", "animationDelay", delays, index),
        timeField("Lasts", "animationDuration", durations, index, 0.01),
      ),
    ]),
  );
}
