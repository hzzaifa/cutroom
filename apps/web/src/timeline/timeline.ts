/** The timeline: tracks with clips, the ruler and the playhead. */
import type { ClipInput } from "@cutroom/contracts/operations";
import { addClip, uploadFiles } from "../editor/actions.ts";
import { isMenuPress, startDrag } from "../editor/drag.ts";
import { emit, on } from "../editor/events.ts";
import { pause, play, seek } from "../editor/playback.ts";
import { editor, findTrack, isLoaded, openSceneClip } from "../editor/state.ts";
import { h, query } from "../lib/dom.ts";
import { onThemeChange } from "../lib/theme.ts";
import { toast } from "../lib/toast.ts";
import { openEmptyMenu, openMarkerMenu, openNoteMenu, openRulerMenu } from "../menus/emptyMenus.ts";
import { CLIP_DRAG_TYPE } from "../panel/panelItem.ts";
import { animationRows } from "./animationRow.ts";
import { clipElements, forgetDeletedClips, pulseClips } from "./clipElement.ts";
import { startMarquee } from "./marquee.ts";
import { highlightRow, rowAt, rowsElement } from "./rows.ts";
import { drawRuler } from "./ruler.ts";
import {
  HEADER_WIDTH,
  innerElement,
  MAX_ZOOM,
  MIN_ZOOM,
  scrollElement,
  snapTime,
  timeAtPointer,
  toPixels,
  toSeconds,
  visibleWidth,
} from "./scale.ts";
import { initToolbar } from "./toolbar.ts";
import { trackRow } from "./trackRow.ts";

/** Empty room after the last clip, in seconds, for a video that is wider than the window. */
const ROOM_AT_END = 4;
/** What stays free after the last clip when the whole video fits, in pixels. */
const MARGIN_AT_END = 40;
const FIRST_ZOOM_LIMIT = 140;
const WHEEL_ZOOM_SPEED = 0.01;

export function initTimeline(): void {
  const scroll = scrollElement();
  innerElement().append(
    h("div", { class: "playhead-handle" }, h("i")),
    h(
      "div",
      { class: "ruler", onpointerdown: scrub },
      h("div", { class: "corner" }),
      h("canvas"),
      h("div", { class: "marks" }),
    ),
    h("div", { class: "timeline-rows", onpointerdown: startMarquee }),
    h("div", { class: "playhead" }),
    h("div", { class: "snap-line", hidden: true }),
  );
  const toolbar = initToolbar({ zoomTo });

  /** Keeps the anchor in place: the pointer, or else the playhead when it can be seen. */
  function zoomTo(pixelsPerSecond: number, anchor?: number): void {
    const playhead = toPixels(editor.time) - scroll.scrollLeft;
    const fixed = anchor ?? Math.min(visibleWidth(), Math.max(0, playhead));
    const time = toSeconds(scroll.scrollLeft + fixed);
    editor.pixelsPerSecond = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pixelsPerSecond));
    toolbar.showZoom();
    draw();
    scroll.scrollLeft = anchor === 0 ? 0 : toPixels(time) - fixed;
    drawRuler();
  }

  scroll.addEventListener("scroll", () => {
    drawRuler();
    hidePlayheadBehindNames();
  });
  scroll.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const anchor = event.clientX - scroll.getBoundingClientRect().left - HEADER_WIDTH;
      const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED);
      zoomTo(editor.pixelsPerSecond * factor, anchor);
    },
    { passive: false },
  );
  scroll.addEventListener("contextmenu", openMenu);
  /* What was left out while typing. */
  scroll.addEventListener("focusout", () => setTimeout(draw));
  acceptDrops(scroll);
  initSplitter();

  on("change", ({ isFirst }) => {
    if (!isFirst) return draw();
    showAllTracks();
    const fitting =
      (visibleWidth() - MARGIN_AT_END) / Math.max(ROOM_AT_END, editor.project.duration);
    zoomTo(Math.min(FIRST_ZOOM_LIMIT, fitting), 0);
  });
  on("select", draw);
  on("sceneReady", draw);
  on("time", movePlayhead);
  on("zoom", (factor) => zoomTo(editor.pixelsPerSecond * factor));
  on("pulse", pulseClips);
  addEventListener("resize", draw);
  onThemeChange(draw);
}

/** A name being typed would lose its field when everything is drawn again. */
function isTypingName(): boolean {
  const { activeElement } = document;
  return activeElement instanceof HTMLInputElement && innerElement().contains(activeElement);
}

function draw(): void {
  if (!isLoaded() || isTypingName()) return;
  const { tracks, clips, duration } = editor.project;
  const scroll = scrollElement();
  const { scrollTop } = scroll;
  const isAllVisible = toPixels(duration) + MARGIN_AT_END <= visibleWidth() + 1;
  innerElement().style.width = isAllVisible
    ? "100%"
    : `${HEADER_WIDTH + toPixels(duration + ROOM_AT_END)}px`;

  const openScene = openSceneClip();
  const rows = tracks.flatMap((track) => [
    trackRow(track),
    ...(openScene?.track === track.id ? animationRows(openScene) : []),
  ]);
  const isEmpty = !clips.length;
  const hint = h("div", { class: "hint" }, "Ask your agent for a video, or drop in a file.");
  rowsElement().replaceChildren(...rows, ...(isEmpty ? [hint] : []));
  innerElement().classList.toggle("without-clips", isEmpty);
  forgetDeletedClips();
  drawMarks();
  drawSelection();
  scroll.scrollTop = scrollTop;
  drawRuler();
  emit("time");
}

function drawSelection(): void {
  for (const [id, element] of clipElements()) {
    element.classList.toggle("selected", editor.selection.has(id));
  }
}

function drawMarks(): void {
  const { markers, notes } = editor.project;
  const at = (time: number) => `left:${toPixels(time)}px`;
  query(".marks").replaceChildren(
    ...markers.map((marker) => {
      const words = h("div", { class: "marker", style: at(marker.t) }, marker.label);
      words.oncontextmenu = (event) => openMarkerMenu(event, marker, words);
      return words;
    }),
    ...notes.map((note) => {
      const { t, text, reply, done } = note;
      const show = () => {
        seek(t);
        toast(reply ? `${text}  →  ${reply}` : text);
      };
      const className = `pin${done ? " done" : ""}`;
      return h("div", {
        class: className,
        title: text,
        style: at(t),
        onclick: show,
        oncontextmenu: (event) => openNoteMenu(event, note),
      });
    }),
  );
}

function movePlayhead(): void {
  const x = toPixels(editor.time);
  const transform = `translateX(${x}px)`;
  query(".playhead").style.transform = transform;
  query(".playhead-handle").style.transform = transform;
  hidePlayheadBehindNames();
  if (!editor.isPlaying) return;
  const scroll = scrollElement();
  const visible = x - scroll.scrollLeft;
  if (visible > visibleWidth() - 30 || visible < 0) scroll.scrollLeft = x - 60;
}

function hidePlayheadBehindNames(): void {
  const isBehind = toPixels(editor.time) < scrollElement().scrollLeft;
  innerElement().classList.toggle("playhead-behind", isBehind);
}

/** Dragging along the ruler moves the playhead. Playback goes on after. */
function scrub(event: PointerEvent): void {
  if (isMenuPress(event) || (event.target as Element).closest(".pin, .corner")) return;
  const wasPlaying = editor.isPlaying;
  pause();
  seek(timeAtPointer(event));
  startDrag(event, {
    move: (_dx, _dy, moved) => seek(Math.min(timeAtPointer(moved), editor.project.duration)),
    end: () => {
      if (wasPlaying) play();
    },
  });
}

/** For what has no menu of its own: the ruler, and places without a clip. */
function openMenu(event: MouseEvent): void {
  const target = event.target as Element;
  event.preventDefault();
  if (!isLoaded() || target.closest(".corner, .animation-row")) return;
  const time = Math.max(0, snapTime(timeAtPointer(event)).time);
  if (target.closest(".ruler")) openRulerMenu(event, time);
  else openEmptyMenu(event, { time, track: findTrack(rowAt(event)?.dataset.track) });
}

/** Files from the computer, and items from the panel on the left. */
function acceptDrops(scroll: HTMLElement): void {
  scroll.addEventListener("dragover", (event) => {
    event.preventDefault();
    highlightRow(rowAt(event));
  });
  scroll.addEventListener("dragleave", () => highlightRow(null));
  scroll.addEventListener("drop", (event) => {
    event.preventDefault();
    highlightRow(null);
    const { dataTransfer } = event;
    const start = Math.max(0, snapTime(timeAtPointer(event)).time);
    if (dataTransfer?.files.length) {
      event.stopPropagation();
      void uploadFiles([...dataTransfer.files], start);
      return;
    }
    const json = dataTransfer?.getData(CLIP_DRAG_TYPE);
    if (!json) return;
    const track = rowAt(event)?.dataset.track;
    addClip({ ...(JSON.parse(json) as ClipInput), start, track }).catch(() => {});
  });
}

const MIN_HEIGHT = 150;
/** What the rest of the window keeps. */
const ROOM_ABOVE = 300;
/** How much of the window the timeline takes by itself. Dragging can give it more. */
const LARGEST_SHARE = 0.42;

function setHeight(height: number): void {
  document.documentElement.style.setProperty("--timeline-height", `${height}px`);
  emit("layout");
}

/** Makes the timeline taller when a video opens with more tracks than fit. */
function showAllTracks(): void {
  draw();
  const { scrollHeight, clientHeight } = scrollElement();
  if (scrollHeight <= clientHeight) return;
  const height = query("#timeline").clientHeight;
  setHeight(
    Math.max(height, Math.min(innerHeight * LARGEST_SHARE, height + scrollHeight - clientHeight)),
  );
}

function initSplitter(): void {
  query("#split").addEventListener("pointerdown", (event) => {
    const { clientHeight } = query("#timeline");
    startDrag(event, {
      move(_dx, dy) {
        const height = Math.max(MIN_HEIGHT, Math.min(innerHeight - ROOM_ABOVE, clientHeight - dy));
        setHeight(height);
        drawRuler();
      },
    });
  });
}
