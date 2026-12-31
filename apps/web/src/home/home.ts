import { MARK_SVG } from "../brand/mark.ts";
import { api } from "../lib/api.ts";
import { h, query } from "../lib/dom.ts";
import { finishLoading } from "../lib/loading.ts";
import { initPopover, openPopover } from "../lib/popover.ts";
import { createThemeButton } from "../lib/theme.ts";
import { firstVideo } from "./firstVideo.ts";
import { projectCard } from "./projectCard.ts";
import { shapePicker } from "./shapePicker.ts";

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
  const refresh = async () => {
    const projects = await api.listProjects().catch(() => null);
    const signature = JSON.stringify(projects);
    if (!projects || signature === shown) return;
    const drawn = await Promise.all(projects.map((project) => projectCard(project, refresh)));
    /* Somebody is typing a new name. The next refresh is soon enough. */
    if (cards.querySelector("input")) return;
    shown = signature;
    cards.replaceChildren(...drawn);
    content.replaceChildren(...(projects.length ? [title, cards] : [firstVideo()]));
  };
  return refresh;
}

function newVideoButton(): HTMLElement {
  const button = h("button", { class: "primary" }, "New video");
  button.onclick = () => openPopover(button, shapePicker());
  return button;
}
