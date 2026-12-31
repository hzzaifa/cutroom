import type { ProjectSummary } from "@cutroom/contracts/project";
import { MARK_SVG } from "../brand/mark.ts";
import { thumbnailUrl } from "../editor/state.ts";
import { api, createProjectApi } from "../lib/api.ts";
import { h, query } from "../lib/dom.ts";
import { finishLoading } from "../lib/loading.ts";
import { initPopover } from "../lib/popover.ts";
import { createThemeButton } from "../lib/theme.ts";
import { toastError } from "../lib/toast.ts";

const REFRESH_INTERVAL = 2500;

const SIZES = [
  ["1080x1920", "Reel, 1080 × 1920"],
  ["1920x1080", "Landscape, 1920 × 1080"],
  ["1080x1350", "Feed, 1080 × 1350"],
  ["1080x1080", "Square, 1080 × 1080"],
] as const;

const FRAME_RATES = ["30", "24", "60"];

export function startHome(): void {
  const cards = h("div", { class: "cards" });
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
    h(
      "div",
      { class: "home-content" },
      h("div", { class: "home-title" }, h("h1", {}, "Videos"), newVideoForm()),
      cards,
    ),
  );
  initPopover();
  const refresh = createCardRefresher(cards);
  void refresh().finally(finishLoading);
  setInterval(refresh, REFRESH_INTERVAL);
}

function newVideoForm(): HTMLElement {
  const name = h("input", { placeholder: "Name of the video", "aria-label": "Name" });
  const size = h(
    "select",
    { "aria-label": "Size" },
    SIZES.map(([value, label]) => h("option", { value }, label)),
  );
  const fps = h(
    "select",
    { "aria-label": "Frames per second" },
    FRAME_RATES.map((value) => h("option", { value }, `${value} fps`)),
  );
  const create = async () => {
    const [width, height] = size.value.split("x");
    const title = name.value.trim() || "Untitled";
    try {
      const project = await api.createProject({ name: title, width, height, fps: fps.value });
      location.href = `/p/${project.slug}`;
    } catch (error) {
      toastError(error);
    }
  };
  name.onkeydown = ({ key }) => {
    if (key === "Enter") void create();
  };
  const button = h("button", { class: "primary", onclick: () => void create() }, "New video");
  return h("div", { class: "new" }, name, size, fps, button);
}

/** Redraws the cards only when something changed, so that they don't flicker. */
function createCardRefresher(cards: HTMLElement): () => Promise<void> {
  let shown: string | undefined;
  return async () => {
    const projects = await api.listProjects().catch(() => null);
    const signature = JSON.stringify(projects);
    if (!projects || signature === shown) return;
    shown = signature;
    if (!projects.length) {
      cards.replaceChildren(noVideos());
      return;
    }
    cards.replaceChildren(...(await Promise.all(projects.map(projectCard))));
  };
}

const noVideos = (): HTMLElement =>
  h(
    "div",
    { class: "no-videos" },
    h("b", {}, "No videos yet"),
    h("span", { class: "dim" }, "Name one above, or ask your agent to start it."),
  );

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
      h("div", { class: "dim" }, describeSize(project)),
    ),
  );
}

const describeSize = ({ width, height, duration }: ProjectSummary): string =>
  `${width} × ${height}, ${duration.toFixed(1)} s`;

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
