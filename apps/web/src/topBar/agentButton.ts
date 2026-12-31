import type { ConnectAnswer } from "@cutroom/contracts/api";
import { api } from "../lib/api.ts";
import { h, query } from "../lib/dom.ts";
import { icon } from "../lib/icons.ts";
import { openPopover } from "../lib/popover.ts";

/** How long to show what an agent just did, in milliseconds. */
const WORKING_TIME = 3500;

let isConnected = false;
let launch: ConnectAnswer | undefined;
let timer: number | undefined;

export function initAgentButton(): void {
  draw();
  api
    .connect()
    .then((answer) => {
      launch = answer;
    })
    .catch(() => {});
  query("#agent").onclick = ({ currentTarget }) => openInstructions(currentTarget as Element);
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

function openInstructions(anchor: Element): void {
  openPopover(
    anchor,
    h("h2", {}, "Connect an agent"),
    h(
      "p",
      {},
      "Cutroom is an MCP server that starts with this command. Add it to your agent once, then ask for a video in plain words and watch it appear here.",
    ),
    h("code", {}, launch ? shellCommand(launch) : ""),
    h("p", {}, "Or, for agents that are set up with a file:"),
    h("pre", {}, launch ? configFile(launch) : ""),
    h(
      "p",
      {},
      "To point at something: select it, or press N to pin a note to this moment, then tell your agent to look.",
    ),
  );
}

const shellCommand = ({ command, args }: ConnectAnswer): string =>
  [command, ...args].map((part) => (/^[\w./-]+$/.test(part) ? part : `"${part}"`)).join(" ");

const configFile = ({ command, args }: ConnectAnswer): string =>
  JSON.stringify({ mcpServers: { cutroom: { command, args } } }, null, 2);
