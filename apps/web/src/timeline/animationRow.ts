/** A lane for each animated element of the open scene, where its timing can be dragged. */
import type { Clip } from "@cutroom/contracts/project";
import type { DrawnLayer, LayerAnimation } from "@cutroom/contracts/runtime";
import { startDrag } from "../editor/drag.ts";
import { applyOperations } from "../editor/project.ts";
import { selectInScene } from "../editor/selection.ts";
import { editor } from "../editor/state.ts";
import { h } from "../lib/dom.ts";
import { roundTo } from "../lib/time.ts";
import { layersOf } from "../stage/viewport.ts";
import { toPixels, toSeconds } from "./scale.ts";

const MAX_ROWS = 40;
const MIN_SECONDS = 0.05;

export const animationRows = (clip: Clip): HTMLElement[] =>
  layersOf(clip)
    .filter(({ anims }) => anims.length)
    .slice(0, MAX_ROWS)
    .map((layer) => animationRow(clip, layer));

function animationRow(clip: Clip, layer: DrawnLayer): HTMLElement {
  const { n, name, anims } = layer;
  return h(
    "div",
    { class: `track-row animation-row${editor.layer?.n === n ? " on" : ""}` },
    h(
      "div",
      { class: "track-header", onclick: () => selectInScene(clip.id, { n, name }) },
      h("span", {}, name),
    ),
    h(
      "div",
      { class: "lane" },
      anims.map((_, index) => animationBar(clip, layer, index)),
    ),
  );
}

const repeatsOf = ({ count }: LayerAnimation): number => parseFloat(count) || 1;

function animationBar(clip: Clip, layer: DrawnLayer, index: number): HTMLElement | null {
  const animation = layer.anims[index];
  if (!animation) return null;
  const { name, delay, dur, count } = animation;
  const { speed = 1, in: skipped = 0 } = clip;
  const isEndless = count === "infinite";
  const length = isEndless ? Math.max(0.1, clip.dur * speed - delay) : dur * repeatsOf(animation);
  const left = (seconds: number) => `${toPixels(clip.start + (seconds - skipped) / speed)}px`;
  const width = (seconds: number) => `${toPixels(seconds / speed)}px`;

  const bar = h(
    "div",
    {
      class: "animation-bar",
      title: `${name}: starts ${delay.toFixed(2)} s, lasts ${dur.toFixed(2)} s`,
      style: `left:${left(delay)};width:${width(length)}`,
      onpointerdown: start,
    },
    !isEndless && h("div", { class: "edge" }),
  );

  function start(event: PointerEvent): void {
    if (!animation) return;
    event.stopPropagation();
    const isResize = (event.target as Element).classList.contains("edge");
    let value = isResize ? dur : delay;
    startDrag(event, {
      move(dx) {
        const seconds = toSeconds(dx) * speed;
        if (isResize) {
          value = roundTo(Math.max(MIN_SECONDS, dur + seconds / repeatsOf(animation)), 2);
          bar.style.width = width(value * repeatsOf(animation));
        } else {
          value = roundTo(delay + seconds, 2);
          bar.style.left = left(value);
        }
      },
      async end(moved) {
        if (!moved) return selectInScene(clip.id, { n: layer.n, name: layer.name });
        await saveTiming(clip, layer, index, isResize ? "dur" : "delay", value);
      },
    });
  }
  return bar;
}

/** CSS keeps the times of all animations in one list, so the whole list is written. */
async function saveTiming(
  clip: Clip,
  layer: DrawnLayer,
  index: number,
  field: "delay" | "dur",
  value: number,
): Promise<void> {
  const times = layer.anims.map((animation, position) =>
    position === index ? value : animation[field],
  );
  const property = field === "dur" ? "animationDuration" : "animationDelay";
  const style = { [property]: times.map((time) => `${roundTo(time, 3)}s`).join(", ") };
  await applyOperations([{ op: "editLayer", clip: clip.id, n: layer.n, style }], {
    label: "Animation timing",
  });
}
