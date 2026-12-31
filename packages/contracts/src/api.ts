/** Bodies and answers of the editor's HTTP calls. */
import type { ExportFormat } from "./events.ts";
import type { Operation } from "./operations.ts";
import type { Asset } from "./project.ts";

export interface CreateProjectBody {
  name?: string;
  width?: number | string;
  height?: number | string;
  fps?: number | string;
  background?: string;
}

export interface OperationsBody {
  ops: Operation[];
  label?: string;
  /** Changes that share a key, such as one drag, become a single undo step. */
  key?: string;
}

export interface OperationsAnswer {
  out: unknown[];
  rev: number;
}

export interface SelectedLayer {
  clip: string;
  n: number;
  name?: string;
}

/** What the person is looking at, so an agent can tell what "this" means. */
export interface UiStateBody {
  playhead?: number;
  selection?: string[];
  layer?: SelectedLayer | null;
}

export interface ExportBody {
  format?: ExportFormat;
  scale?: number;
  from?: number;
  to?: number;
}

/** What the editor remembers about how it looks. */
export const PREFERENCES = ["theme", "hidden-panels", "folded-sections"] as const;
export type Preference = (typeof PREFERENCES)[number];

export interface PreferenceBody {
  name: Preference;
  /** Null forgets it. */
  value: string | null;
}

export interface ImportAnswer {
  asset?: Asset;
  film?: Asset;
  audio?: Asset | null;
}

export interface SceneSourceAnswer {
  name: string;
  html: string;
}

export interface ConnectAnswer {
  command: string;
  args: string[];
}
