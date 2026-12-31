import type { SelectedLayer } from "@cutroom/contracts/api";
import type { LaunchBrowser } from "./browser/browser.ts";
import type { ServerConfig } from "./config.ts";
import { MediaImporter } from "./media/importMedia.ts";
import { ProjectStore } from "./projects/projectStore.ts";
import { Exporter } from "./render/exporter.ts";
import { PreviewRenderer } from "./render/previewRenderer.ts";

/** What the person is looking at right now. */
export interface EditorState {
  slug: string | null;
  playhead: number;
  selection: string[];
  layer: SelectedLayer | null;
}

export const noEditor = (): EditorState => ({
  slug: null,
  playhead: 0,
  selection: [],
  layer: null,
});

/** Everything the HTTP routes and the agent's tools work with. */
export interface Cutroom {
  config: ServerConfig;
  /** Known once the server listens. */
  baseUrl: string;
  store: ProjectStore;
  preview: PreviewRenderer;
  exporter: Exporter;
  importer: MediaImporter;
  editor: EditorState;
  /** When an agent last called, in milliseconds since 1970. */
  agentSeenAt: number;
}

export function createCutroom(config: ServerConfig, launchBrowser: LaunchBrowser): Cutroom {
  const getBaseUrl = () => cutroom.baseUrl;
  const store = new ProjectStore(config.projectsDir);
  const preview = new PreviewRenderer(store, launchBrowser, getBaseUrl);
  const cutroom: Cutroom = {
    config,
    baseUrl: "",
    store,
    preview,
    exporter: new Exporter(store, launchBrowser, getBaseUrl),
    importer: new MediaImporter(store, (slug, film) => preview.inspectFilm(slug, film)),
    editor: noEditor(),
    agentSeenAt: 0,
  };
  return cutroom;
}
