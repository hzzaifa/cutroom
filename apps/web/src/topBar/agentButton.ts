import { openConnectInstructions } from "../lib/connectInstructions.ts";
import { query } from "../lib/dom.ts";
import { icon } from "../lib/icons.ts";

/** How long to show what an agent just did, in milliseconds. */
const WORKING_TIME = 3500;

let isConnected = false;
let timer: number | undefined;

export function initAgentButton(): void {
  draw();
  const button = query("#agent");
  button.onclick = () => void openConnectInstructions(button);
}

export function showAgentConnected(): void {
  isConnected = true;
  draw();
}

export function showAgentWorking(label: string): void {
  isConnected = true;
  draw(label);
  timer = window.setTimeout(() => draw(), WORKING_TIME);
}

/** Once an agent is here, only an icon is left. What it does shows in the middle of the bar. */
function draw(activity = ""): void {
  clearTimeout(timer);
  const button = query("#agent");
  button.className = isConnected ? "icon connected" : "button";
  button.title = isConnected ? "Agent connected" : "";
  if (isConnected) button.innerHTML = icon("plug");
  else button.textContent = "Connect an agent";
  query("#agent-activity").textContent = activity;
}
