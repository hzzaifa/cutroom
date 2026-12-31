/** Right side: everything about what is selected. */
import { deleteSelection, duplicateSelection, run } from "../editor/actions.ts";
import { emit, on } from "../editor/events.ts";
import { editor, isLoaded, selectedClips } from "../editor/state.ts";
import { h, query, type Child } from "../lib/dom.ts";
import { viewOf } from "../stage/viewport.ts";
import { clipPane } from "./clipPane.ts";
import { forgetFields, refreshFields, section } from "./fields.ts";
import { layerPane } from "./layerPane.ts";
import { projectPane } from "./projectPane.ts";

const SCENE_CHECK_INTERVAL = 250;
/** Focus moves from one field to the next in steps, in milliseconds. */
const FOCUS_DELAY = 60;

export function initInspector(): void {
  const container = query("#right");
  let shownSelection = "";
  let shownRevision = -1;

  const isTyping = () =>
    container.contains(document.activeElement) &&
    /^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName ?? "");

  const redraw = () => {
    shownSelection = describeSelection();
    shownRevision = editor.project.rev;
    const { scrollTop } = container;
    forgetFields();
    container.replaceChildren(h("div", {}, choosePane()));
    container.scrollTop = scrollTop;
  };
  /** Leaves the field somebody is typing in alone, and only updates the values around it. */
  const update = () => {
    if (!isLoaded()) return;
    const isSameSelection = describeSelection() === shownSelection;
    if (isSameSelection && editor.project.rev === shownRevision) return;
    if (isSameSelection && isTyping()) refreshFields();
    else redraw();
  };

  on("change", update);
  on("select", redraw);
  on("time", () => {
    if (!editor.isPlaying) refreshFields();
  });
  container.addEventListener("focusout", () => {
    setTimeout(() => {
      if (!container.contains(document.activeElement)) update();
    }, FOCUS_DELAY);
  });
  watchSceneOnScreen(() => {
    if (!container.contains(document.activeElement)) redraw();
    emit("sceneReady");
  });
}

const describeSelection = (): string =>
  JSON.stringify([[...editor.selection], editor.openScene, editor.layer?.n]);

function choosePane(): Child[] {
  const clips = selectedClips();
  const [clip] = clips;
  if (!clip) return projectPane();
  if (clips.length > 1) return [severalClipsPane(clips.length)];
  return layerPane(clip) ?? clipPane(clip);
}

const severalClipsPane = (count: number): HTMLElement =>
  section(
    `${count} clips selected`,
    h(
      "div",
      { class: "row" },
      h("button", { class: "button", onclick: run(duplicateSelection) }, "Duplicate"),
      h("button", { class: "button", onclick: run(() => deleteSelection()) }, "Delete"),
    ),
  );

/** Scenes load on their own time. Calls back when the selected one can list its layers. */
function watchSceneOnScreen(onReady: () => void): void {
  let known: HTMLIFrameElement | undefined;
  setInterval(() => {
    if (!isLoaded()) return;
    const [clip] = selectedClips();
    const view = clip?.type === "scene" ? viewOf(clip) : undefined;
    const runtime = view?.sceneRuntime?.();
    if (!view?.frame || view.frame === known || !runtime) return;
    known = view.frame;
    void runtime.ready.then(onReady);
  }, SCENE_CHECK_INTERVAL);
}
