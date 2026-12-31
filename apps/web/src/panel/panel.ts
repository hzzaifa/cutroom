/** Left side: scenes, media and notes. */
import { on } from "../editor/events.ts";
import { editor } from "../editor/state.ts";
import { h, query, type Child } from "../lib/dom.ts";
import { mediaTab } from "./mediaTab.ts";
import { notesTab } from "./notesTab.ts";
import { scenesTab } from "./scenesTab.ts";

const TABS: Record<string, (redraw: () => void) => Child[]> = {
  Scenes: scenesTab,
  Media: mediaTab,
  Notes: notesTab,
};

export function initPanel(): void {
  const nav = query("#left .tabs");
  const pane = query("#left .pane");
  let current = "Scenes";

  const drawTabs = () => {
    const openNotes = editor.project.notes.filter(({ done }) => !done).length;
    const buttons = Object.keys(TABS).map((name) => {
      const onclick = () => {
        current = name;
        draw();
      };
      const count = name === "Notes" && openNotes ? h("b", {}, String(openNotes)) : null;
      return h(
        "button",
        { role: "tab", class: name === current ? "on" : "", onclick },
        name,
        count,
      );
    });
    nav.replaceChildren(...buttons);
  };
  const draw = () => {
    drawTabs();
    /* Somebody is typing a path. */
    if (document.activeElement?.matches("#left .pane input")) return;
    pane.replaceChildren(h("div", {}, TABS[current]?.(draw) ?? []));
  };
  on("change", draw);
}
