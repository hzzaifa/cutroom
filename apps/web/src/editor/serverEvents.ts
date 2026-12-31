import type { ServerEvent } from "@cutroom/contracts/events";
import { finishLoading, stopLoading } from "../lib/loading.ts";
import { acceptPreference } from "../lib/preferences.ts";
import { applyTheme } from "../lib/theme.ts";
import { toast, toastError } from "../lib/toast.ts";
import { showAgentConnected, showAgentWorking } from "../topBar/agentButton.ts";
import { receiveExportJob } from "../topBar/exportPopover.ts";
import { emit } from "./events.ts";
import { play, seek } from "./playback.ts";
import { acceptProject } from "./project.ts";
import { selectClips } from "./selection.ts";
import { editor, findClip, isLoaded } from "./state.ts";

/** Follows the project live. The browser reconnects by itself when the server comes back. */
export function followServer(slug: string): void {
  let isLost = false;
  const source = new EventSource(editor.api.eventsUrl);

  source.addEventListener("message", ({ data }) => {
    const event = JSON.parse(String(data)) as ServerEvent;
    if (event.type === "hello" && isLost) {
      isLost = false;
      toast("Connected again.");
    }
    handleEvent(event, slug);
  });
  source.addEventListener("error", () => {
    if (!isLoaded()) {
      /* Closed means that the server refused. Otherwise the browser tries again. */
      if (source.readyState === EventSource.CLOSED) stopLoading("This video isn't here any more.");
      return;
    }
    if (isLost) return;
    isLost = true;
    toastError("Cutroom's server stopped. Your last saved change is safe.");
  });
}

function handleEvent(event: ServerEvent, slug: string): void {
  switch (event.type) {
    case "hello":
      acceptProject(event.project);
      finishLoading();
      if (event.agent) showAgentConnected();
      break;
    case "change":
      acceptProject(event.project);
      if (event.by === "user") break;
      showAgentWorking(event.label);
      emit("pulse", event.touched);
      break;
    case "agent":
      showAgentConnected();
      break;
    case "removed":
      location.href = "/";
      break;
    case "problem":
      toastError(event.message);
      break;
    case "render":
      receiveExportJob(event.job);
      break;
    case "show":
      if (event.t != null) seek(event.t);
      if (event.clips) selectClips(event.clips.filter((id) => findClip(id)));
      if (event.play) play();
      break;
    case "preference":
      acceptPreference(event.name, event.value);
      if (event.name === "theme") applyTheme();
      break;
    case "projects":
      if (event.open === slug) break;
      toast(`Your agent started a new video: ${event.open}. It is on the start page.`);
  }
}
