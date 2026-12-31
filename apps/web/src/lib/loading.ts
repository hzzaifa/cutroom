/** The screen with the logo, which index.html shows until there is something to see. */
import { h } from "./dom.ts";

/** As long as the transition in styles/loading.css. */
const FADE_TIME = 220;

const loadingScreen = (): HTMLElement | null => document.querySelector<HTMLElement>("#loading");

export function finishLoading(): void {
  const element = loadingScreen();
  if (!element) return;
  element.classList.add("done");
  setTimeout(() => element.remove(), FADE_TIME);
}

/** For when nothing will come. The way back is the start page. */
export function stopLoading(message: string): void {
  loadingScreen()?.replaceChildren(
    h("p", {}, message),
    h("a", { class: "button", href: "/" }, "All videos"),
  );
}
