import { initInspector } from "../inspector/inspector.ts";
import { query } from "../lib/dom.ts";
import { initPopover } from "../lib/popover.ts";
import { initPanel } from "../panel/panel.ts";
import { initStage } from "../stage/stage.ts";
import { initTimeline } from "../timeline/timeline.ts";
import { initTopBar } from "../topBar/topBar.ts";
import { uploadFiles } from "./actions.ts";
import { followServer } from "./serverEvents.ts";
import { initShortcuts } from "./shortcuts.ts";
import { editor, initState } from "./state.ts";

export function startEditor(slug: string): void {
  query("#app").hidden = false;
  initState(slug);
  initPopover();
  initShortcuts();
  initTopBar();
  initPanel();
  initStage();
  initInspector();
  initTimeline();
  acceptDroppedFiles();
  followServer(slug);
}

/** Files can be dropped anywhere. The timeline handles its own, to put them at the right time. */
function acceptDroppedFiles(): void {
  document.body.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
  document.body.addEventListener("drop", (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    void uploadFiles([...event.dataTransfer.files], editor.time);
  });
}
