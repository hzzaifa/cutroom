/** A video on the start page, with what can be done to it. */
import type { ProjectSummary } from "@cutroom/contracts/project";
import { thumbnailUrl } from "../editor/state.ts";
import { createProjectApi } from "../lib/api.ts";
import { h } from "../lib/dom.ts";
import { iconButton } from "../lib/icons.ts";
import { openMenu, type MenuItem } from "../lib/popover.ts";
import { toast, toastError } from "../lib/toast.ts";
import { describeSize } from "./shapePicker.ts";

/** `refresh` draws the cards again after a change. */
export async function projectCard(
  project: ProjectSummary,
  refresh: () => Promise<void>,
): Promise<HTMLElement> {
  const href = `/p/${project.slug}`;
  const name = h("a", { class: "card-name", href }, project.name);
  const items = menuItems(project, refresh, () => editName(name, project, refresh));
  const more = iconButton(
    "more",
    "More",
    () => {
      const { left, bottom } = more.getBoundingClientRect();
      openMenu({ x: left, y: bottom + 4 }, items);
    },
    "more",
  );
  return h(
    "article",
    {
      class: "card",
      oncontextmenu: (event) => {
        /* Keeps the menu of the system for the text that is being edited. */
        if (event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        openMenu({ x: event.clientX, y: event.clientY }, items);
      },
    },
    h("a", { class: "cover", href, tabIndex: -1, draggable: false }, await drawCover(project)),
    h(
      "div",
      { class: "card-text" },
      h("div", {}, name, h("div", { class: "dim" }, describe(project))),
      more,
    ),
  );
}

const describe = (project: ProjectSummary): string =>
  `${describeSize(project)}, ${project.clips ? `${project.duration.toFixed(1)} s` : "empty"}`;

function menuItems(
  { slug, name }: ProjectSummary,
  refresh: () => Promise<void>,
  rename: () => void,
): MenuItem[] {
  const project = createProjectApi(slug);
  const run = (action: () => Promise<unknown>) => () => void action().then(refresh, toastError);
  return [
    ["Open", () => location.assign(`/p/${slug}`)],
    ["Rename", rename],
    ["Duplicate", run(project.duplicate)],
    ["Show in Finder", run(project.showInFinder)],
    "line",
    [
      "Move to Trash",
      run(async () => {
        await project.moveToTrash();
        toast(`“${name}” is in the Trash.`);
      }),
    ],
  ];
}

/** Puts a field where the name is. Enter or a click elsewhere saves, Escape doesn't. */
function editName(
  link: HTMLElement,
  { slug, name }: ProjectSummary,
  refresh: () => Promise<void>,
): void {
  const input = h("input", { class: "card-name", value: name, "aria-label": "Name" });
  input.onblur = () => {
    const typed = input.value.trim();
    input.replaceWith(link);
    if (!typed || typed === name) return;
    link.textContent = typed;
    createProjectApi(slug)
      .apply({ ops: [{ op: "updateProject", patch: { name: typed } }], label: "Rename" })
      .catch((error: unknown) => {
        link.textContent = name;
        toastError(error);
      })
      .finally(() => void refresh());
  };
  input.onkeydown = ({ key }) => {
    if (key === "Escape") input.value = name;
    if (key === "Escape" || key === "Enter") input.blur();
  };
  link.replaceWith(input);
  input.select();
}

/** The first clip that has a picture, or the empty frame. */
async function drawCover(project: ProjectSummary): Promise<HTMLElement> {
  const { slug, clips, width, height } = project;
  const view = clips
    ? await createProjectApi(slug)
        .project()
        .catch(() => null)
    : null;
  const first = view?.clips
    .filter((clip) => clip.type !== "audio")
    .toSorted((a, b) => a.start - b.start)[0];
  if (!first) {
    const frame = `<svg viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="4%"/></svg>`;
    return h("span", { class: "empty-frame", html: frame });
  }
  const src = thumbnailUrl(slug, first, first.dur * 0.6, { size: "large" });
  return h("img", { src, alt: "", draggable: false });
}
