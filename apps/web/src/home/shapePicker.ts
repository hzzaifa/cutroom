import type { ProjectSummary } from "@cutroom/contracts/project";
import { api } from "../lib/api.ts";
import { h } from "../lib/dom.ts";
import { toastError } from "../lib/toast.ts";

type Size = Pick<ProjectSummary, "width" | "height">;

const SHAPES: (Size & { label: string })[] = [
  { label: "Reel", width: 1080, height: 1920 },
  { label: "Landscape", width: 1920, height: 1080 },
  { label: "Feed", width: 1080, height: 1350 },
  { label: "Square", width: 1080, height: 1080 },
];

/** Pixels on the page for each pixel of the video. The same for all, so that they compare. */
const SCALE = 1 / 21;

export const describeSize = ({ width, height }: Size): string => `${width} × ${height}`;

/** One click makes a video. Its name and frame rate can be changed in the editor. */
export const shapePicker = (): HTMLElement =>
  h(
    "div",
    { class: "shapes" },
    SHAPES.map(({ label, ...size }) =>
      h(
        "button",
        { class: "shape", onclick: () => void createVideo(size) },
        h("span", { class: "shape-picture" }, h("i", { style: outline(size) })),
        h("b", {}, label),
        h("span", { class: "dim numeric" }, describeSize(size)),
      ),
    ),
  );

const outline = ({ width, height }: Size): string =>
  `width:${width * SCALE}px;height:${height * SCALE}px`;

async function createVideo({ width, height }: Size): Promise<void> {
  try {
    const { slug } = await api.createProject({ name: "Untitled", width, height, fps: 30 });
    location.href = `/p/${slug}`;
  } catch (error) {
    toastError(error);
  }
}
