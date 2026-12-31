/** The panels left and right of the picture can be hidden, to give it more room. */
import { query } from "../lib/dom.ts";
import { iconButton } from "../lib/icons.ts";
import { rememberedSet } from "../lib/rememberedSet.ts";

type Side = "left" | "right";

const SIDES: Side[] = ["left", "right"];

const hidden = rememberedSet("hidden-panels");
const buttons = new Map<Side, HTMLButtonElement>();

export function initSidePanels(): void {
  for (const side of SIDES) {
    const name = side === "left" ? "panelLeft" : "panelRight";
    buttons.set(
      side,
      iconButton(name, "", () => show(side, hidden.has(side))),
    );
  }
  query("#project-size").after(...pick("left"));
  query("#export").before(...pick("right"));
  draw();
}

const pick = (side: Side): HTMLButtonElement[] => [buttons.get(side)].filter((button) => !!button);

/** Hides both, or shows both again when none is left. */
export function toggleSidePanels(): void {
  const isShowing = SIDES.every((side) => hidden.has(side));
  for (const side of SIDES) show(side, isShowing);
}

function show(side: Side, isShown: boolean): void {
  hidden.set(side, !isShown);
  draw();
}

function draw(): void {
  for (const [side, button] of buttons) {
    const isHidden = hidden.has(side);
    query("#app").classList.toggle(`no-${side}`, isHidden);
    button.title = `${isHidden ? "Show" : "Hide"} the ${side} panel (⌘\\ for both)`;
  }
}
