import { deleteSelection, run, splitAtPlayhead } from "../editor/actions.ts";
import { on } from "../editor/events.ts";
import { openNoteForm } from "../editor/noteForm.ts";
import { togglePlayback } from "../editor/playback.ts";
import { editor, formatProjectTime } from "../editor/state.ts";
import { h, query } from "../lib/dom.ts";
import { icon, iconButton } from "../lib/icons.ts";
import { MAX_ZOOM, MIN_ZOOM, visibleWidth } from "./scale.ts";

export interface ZoomControl {
  /** Zooms to this many pixels for a second. `anchor` stays in place, in visible pixels. */
  zoomTo(pixelsPerSecond: number, anchor?: number): void;
}

const ZOOM_RANGE = MAX_ZOOM / MIN_ZOOM;

export function initToolbar({ zoomTo }: ZoomControl): { showZoom(): void } {
  const playButton = iconButton("play", "Play (space)", togglePlayback, "play");
  const loopButton = iconButton("loop", "Loop", () => {
    editor.isLooping = !editor.isLooping;
    loopButton.classList.toggle("on", editor.isLooping);
  });
  const snapButton = iconButton(
    "magnet",
    "Snap to edges, playhead and marks",
    () => {
      editor.isSnapping = !editor.isSnapping;
      snapButton.classList.toggle("on", editor.isSnapping);
    },
    "on",
  );
  const time = h("span", { class: "time" });
  /* Each step along the slider zooms by the same factor. */
  const slider = h("input", {
    type: "range",
    min: "0",
    max: "100",
    title: "Zoom (+ and -)",
    "aria-label": "Timeline zoom",
    oninput: () => zoomTo(MIN_ZOOM * ZOOM_RANGE ** (Number(slider.value) / 100)),
  });
  const fit = () => zoomTo((visibleWidth() - 40) / Math.max(1, editor.project.duration), 0);

  query(".timeline-bar").append(
    playButton,
    loopButton,
    time,
    h("span", { class: "separator" }),
    iconButton("split", "Split at the playhead (S)", run(splitAtPlayhead)),
    iconButton("trash", "Delete (⌫, with shift closes the gap)", ({ shiftKey }) =>
      run(() => deleteSelection({ ripple: shiftKey }))(),
    ),
    snapButton,
    iconButton(
      "note",
      "Pin a note here (N)",
      ({ currentTarget }) => openNoteForm(currentTarget as Element),
      "note-button",
    ),
    h("span", { class: "grow" }),
    h("button", { class: "button", onclick: fit }, "Fit"),
    slider,
  );

  on("play", () => {
    playButton.innerHTML = icon(editor.isPlaying ? "pause" : "play");
  });
  on("time", () => {
    const total = formatProjectTime(editor.project.duration);
    time.replaceChildren(
      h("span", {}, formatProjectTime(editor.time)),
      h("span", { class: "dim" }, ` / ${total}`),
    );
  });
  return {
    showZoom() {
      const position = Math.log(editor.pixelsPerSecond / MIN_ZOOM) / Math.log(ZOOM_RANGE);
      slider.value = String(100 * position);
    },
  };
}
