/** Which of the themes in styles/themes.css the page shows. */
import { h } from "./dom.ts";
import { icon } from "./icons.ts";
import { openPopover } from "./popover.ts";

const THEMES = [
  ["mist", "Mist"],
  ["linen", "Linen"],
  ["graphite", "Graphite"],
  ["night", "Night"],
] as const;

type Theme = (typeof THEMES)[number][0];

const STORAGE_KEY = "theme";
/** Until someone chooses, the system decides between these two. */
const SYSTEM_LIGHT: Theme = "mist";
const SYSTEM_DARK: Theme = "graphite";

const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function chosenTheme(): Theme | undefined {
  const stored = localStorage.getItem(STORAGE_KEY);
  return THEMES.find(([theme]) => theme === stored)?.[0];
}

function applyTheme(): void {
  document.documentElement.dataset.theme =
    chosenTheme() ?? (prefersDark.matches ? SYSTEM_DARK : SYSTEM_LIGHT);
  for (const listener of listeners) listener();
}

export function initTheme(): void {
  prefersDark.addEventListener("change", applyTheme);
  /* Another window of the editor. */
  addEventListener("storage", ({ key }) => {
    if (key === STORAGE_KEY) applyTheme();
  });
  applyTheme();
}

/** For what is drawn as a picture, which doesn't follow the styles by itself. */
export function onThemeChange(listener: () => void): void {
  listeners.add(listener);
}

function choose(theme: Theme | undefined): void {
  if (theme) localStorage.setItem(STORAGE_KEY, theme);
  else localStorage.removeItem(STORAGE_KEY);
  applyTheme();
}

export function createThemeButton(): HTMLElement {
  const button = h("button", { class: "icon", title: "Theme", html: icon("theme") });
  button.onclick = () => openThemes(button);
  return button;
}

function openThemes(anchor: Element): void {
  const option = (label: string, theme?: Theme) =>
    h(
      "button",
      {
        class: chosenTheme() === theme ? "theme on" : "theme",
        onclick: () => {
          choose(theme);
          openThemes(anchor);
        },
      },
      theme && h("span", { class: "theme-swatch", "data-theme": theme }, h("i"), h("i"), h("i")),
      label,
    );
  openPopover(
    anchor,
    h(
      "div",
      { class: "themes" },
      THEMES.map(([theme, label]) => option(label, theme)),
    ),
    h("div", { class: "themes" }, option("Same as system")),
  );
}
