import type { ProjectPatch } from "@cutroom/contracts/operations";
import { changeLive } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { colorField, field, fieldGrid, numberField, section, selectField } from "./fields.ts";

const FRAME_RATES = [24, 25, 30, 50, 60];
const SIZE_LIMITS = { step: 2, min: 16, max: 7680 };

/** Shown when nothing is selected. */
export function projectPane(): Child[] {
  const { fps, duration, background } = editor.project;
  const set = (patch: ProjectPatch) =>
    void changeLive(
      { op: "updateProject", patch },
      { key: `project-${Object.keys(patch)}`, label: "Settings" },
    );
  const rates = [...new Set([...FRAME_RATES, fps])].toSorted((a, b) => a - b).map(String);
  const length = h("input", {
    value: `${duration.toFixed(2)}s`,
    readOnly: true,
    tabIndex: -1,
    "aria-label": "Length",
  });
  return [
    section(
      "Video",
      fieldGrid(
        numberField({
          label: "W",
          title: "Width",
          get: () => editor.project.width,
          set: (width) => set({ width }),
          ...SIZE_LIMITS,
        }),
        numberField({
          label: "H",
          title: "Height",
          get: () => editor.project.height,
          set: (height) => set({ height }),
          ...SIZE_LIMITS,
        }),
        selectField({
          label: "Frame rate",
          options: rates,
          value: String(fps),
          set: (value) => set({ fps: Number(value) }),
        }),
        field("Length", [length], { className: "still" }),
        colorField("Background", background, (value) => set({ background: value })),
      ),
    ),
  ];
}
