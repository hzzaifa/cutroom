import type { ConnectAnswer } from "@cutroom/contracts/api";
import { api } from "./api.ts";
import { h } from "./dom.ts";
import { openPopover } from "./popover.ts";
import { toastError } from "./toast.ts";

/** How long a button says that it copied, in milliseconds. */
const COPIED_TIME = 1600;

/** Shows how to add Cutroom to an agent. */
export async function openConnectInstructions(anchor: Element): Promise<void> {
  const launch = await api.connect().catch(toastError);
  if (!launch) return;
  openPopover(
    anchor,
    h("h2", {}, "Connect an agent"),
    h("p", {}, "Paste this message to your agent. It sets itself up."),
    copyButton("Copy message", setupMessage(launch), "primary full"),
    h(
      "div",
      { class: "copy-more" },
      copyButton("Copy command", shellCommand(launch)),
      copyButton("Copy JSON config", configFile(launch)),
    ),
  );
}

function copyButton(label: string, text: string, className = "link"): HTMLElement {
  const button = h("button", { class: className }, label);
  button.onclick = () => {
    navigator.clipboard.writeText(text).then(() => {
      button.textContent = "Copied";
      setTimeout(() => {
        button.textContent = label;
      }, COPIED_TIME);
    }, toastError);
  };
  return button;
}

const setupMessage = (launch: ConnectAnswer): string =>
  `Add an MCP server named "cutroom" to your settings, for all my projects. It runs over stdio and starts with this command:

${shellCommand(launch)}

Then tell me if I have to restart you before you can use it.`;

const shellCommand = ({ command, args }: ConnectAnswer): string =>
  [command, ...args].map((part) => (/^[\w./-]+$/.test(part) ? part : `"${part}"`)).join(" ");

const configFile = ({ command, args }: ConnectAnswer): string =>
  JSON.stringify({ mcpServers: { cutroom: { command, args } } }, null, 2);
