import type { ProjectSummary } from "@cutroom/contracts/project";
import { MARK_SVG } from "../brand/mark.ts";
import { thumbnailUrl } from "../editor/state.ts";
import { api, createProjectApi } from "../lib/api.ts";
import { h, query } from "../lib/dom.ts";
import { finishLoading } from "../lib/loading.ts";
import { initPopover, openPopover } from "../lib/popover.ts";
import { createThemeButton } from "../lib/theme.ts";
import { firstVideo } from "./firstVideo.ts";
import { describeSize, shapePicker } from "./shapePicker.ts";

const REFRESH_INTERVAL = 2500;

export function startHome(): void {
  const content = h("div", { class: "home-content" });
  const home = query("#home");
  home.hidden = false;
  home.append(
    h(
      "header",
      { class: "home-bar" },
      h("span", { class: "logo", html: MARK_SVG }),
      "Cutroom",
      h("span", { class: "grow" }),
      createThemeButton(),
    ),
    content,
  );
  initPopover();
  const refresh = createRefresher(content);
  void refresh().finally(finishLoading);
  setInterval(refresh, REFRESH_INTERVAL);
}

/** Redraws only when something changed, so that nothing flickers. */
function createRefresher(content: HTMLElement): () => Promise<void> {
  const title = h("div", { class: "home-title" }, h("h1", {}, "Videos"), newVideoButton());
  const cards = h("div", { class: "cards" });
  let shown: string | undefined;
  return async () => {
    const projects = await api.listProjects().catch(() => null);
    const signature = JSON.stringify(projects);
    if (!projects || signature === shown) return;
    shown = signature;
    if (!projects.length) {
      content.replaceChildren(firstVideo());
      return;
    }
    cards.replaceChildren(...(await Promise.all(projects.map(projectCard))));
    content.replaceChildren(title, cards);
  };
}

function newVideoButton(): HTMLElement {
  const button = h("button", { class: "primary" }, "New video");
  button.onclick = () => openPopover(button, shapePicker());
  return button;
}

async function projectCard(project: ProjectSummary): Promise<HTMLElement> {
  const cover = await findCover(project);
  return h(
    "a",
    { class: "card", href: `/p/${project.slug}` },
    h("div", { class: "cover", style: cover ? `background-image:url("${cover}")` : "" }),
    h(
      "div",
      { class: "card-text" },
      h("div", {}, project.name),
      h("div", { class: "dim" }, `${describeSize(project)}, ${project.duration.toFixed(1)} s`),
    ),
  );
}

/** A picture of the first clip that has one. */
async function findCover({ slug, clips }: ProjectSummary): Promise<string | null> {
  if (!clips) return null;
  const project = await createProjectApi(slug)
    .project()
    .catch(() => null);
  const first = project?.clips
    .filter((clip) => clip.type !== "audio")
    .toSorted((a, b) => a.start - b.start)[0];
  return first ? thumbnailUrl(slug, first, first.dur * 0.6) : null;
}
