/** Messages the server pushes to an open editor. */
import type { Preference } from "./api.ts";
import type { ProjectView } from "./project.ts";

export type ExportFormat = "mp4" | "gif" | "png";
export type ExportState = "running" | "done" | "failed" | "cancelled";

export interface ExportJob {
  /** Missing for files that were exported before the server started. */
  id?: string;
  name: string;
  state: ExportState;
  slug?: string;
  format?: ExportFormat;
  file?: string;
  stage?: string;
  done?: number;
  total?: number;
  error?: string;
  size?: number;
  /** Seconds. */
  took?: number;
  /** When the file was written, in milliseconds since 1970. */
  at?: number;
  problems?: ClipProblem[];
}

export interface ClipProblem {
  clip: string;
  message: string;
}

/** Who made a change. "disk" is somebody editing the files directly. */
export type Author = "user" | "agent" | "disk";

export type ServerEvent =
  | { type: "hello"; project: ProjectView; agent: boolean }
  | { type: "change"; by: Author; touched: string[]; label: string; project: ProjectView }
  | { type: "agent" }
  /** The project was moved to the Trash. */
  | { type: "removed" }
  | { type: "problem"; message: string }
  | { type: "render"; job: ExportJob }
  | { type: "show"; t?: number; clips?: string[]; play?: boolean }
  | { type: "projects"; open: string }
  | { type: "preference"; name: Preference; value: string | null };
