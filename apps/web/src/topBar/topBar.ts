import { travel } from "../editor/actions.ts";
import { on } from "../editor/events.ts";
import { change } from "../editor/project.ts";
import { initSidePanels } from "../editor/sidePanels.ts";
import { editor } from "../editor/state.ts";
import { blurOnEnter, query } from "../lib/dom.ts";
import { icon } from "../lib/icons.ts";
import { createThemeButton } from "../lib/theme.ts";
import { initAgentButton } from "./agentButton.ts";
import { initExportButton } from "./exportPopover.ts";
import { createShortcutButton } from "./shortcutList.ts";

export function initTopBar(): void {
  const undo = query<HTMLButtonElement>("#undo");
  const redo = query<HTMLButtonElement>("#redo");
  query("#back").innerHTML = icon("back");
  undo.innerHTML = icon("undo");
  redo.innerHTML = icon("redo");
  undo.onclick = () => travel("undo");
  redo.onclick = () => travel("redo");

  const name = query<HTMLInputElement>("#project-name");
  name.onchange = () => change({ op: "updateProject", patch: { name: name.value } });
  name.onkeydown = blurOnEnter;

  on("change", () => {
    const { project } = editor;
    if (document.activeElement !== name) name.value = project.name;
    query("#project-size").textContent = `${project.width} × ${project.height}, ${project.fps} fps`;
    undo.disabled = !project.canUndo;
    redo.disabled = !project.canRedo;
  });
  query("#export").before(createShortcutButton(), createThemeButton());
  initSidePanels();
  initAgentButton();
  initExportButton();
}
