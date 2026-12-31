import type { Clip, ProjectView } from "@cutroom/contracts/project";

interface NaturalSize {
  w?: number;
  h?: number;
}

/** Sizes a clip's box: its own w and h when set, else as large as fits the frame. */
export function fitBox(
  box: HTMLElement,
  clip: Clip,
  project: ProjectView,
  natural: NaturalSize,
): void {
  const { width, height } = computeBoxSize(clip, project, natural);
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;
  box.style.borderRadius = clip.radius ? `${clip.radius}px` : "";
}

export function computeBoxSize(
  clip: Clip,
  project: Pick<ProjectView, "width" | "height">,
  natural: NaturalSize,
): { width: number; height: number } {
  const frame = { width: project.width, height: project.height };
  const { w, h } = natural;
  if (!w || !h) return frame;
  if (clip.type === "shape") return { width: clip.w || w, height: clip.h || h };
  if (clip.w && clip.h) return { width: clip.w, height: clip.h };
  if (clip.w) return { width: clip.w, height: (clip.w * h) / w };
  if (clip.h) return { width: (clip.h * w) / h, height: clip.h };
  if (clip.fit === "cover") return frame;
  const scale = Math.min(project.width / w, project.height / h);
  return { width: w * scale, height: h * scale };
}
