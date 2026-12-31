import { openConnectInstructions } from "../lib/connectInstructions.ts";
import { h } from "../lib/dom.ts";
import { shapePicker } from "./shapePicker.ts";

/** The start page while there are no videos: pick a shape, or let an agent begin. */
export function firstVideo(): HTMLElement {
  const connect = h("button", { class: "button" }, "Connect an agent");
  connect.onclick = () => void openConnectInstructions(connect);
  return h(
    "div",
    { class: "first-video" },
    h("h1", {}, "Start your first video"),
    h("p", { class: "dim" }, "Pick a shape. You can change it later."),
    shapePicker(),
    h("div", { class: "or-agent dim" }, "Or have an agent make it", connect),
  );
}
