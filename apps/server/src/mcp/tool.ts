import type { ClipProblem } from "@cutroom/contracts/events";
import type { Cutroom } from "../cutroom.ts";
import type { Picture } from "../render/previewRenderer.ts";
import { optional, text, type Arguments, type Fields } from "./schema.ts";

export type ToolContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

/** Tools return plain values, which are sent as JSON, or content they put together themselves. */
export class ToolAnswer {
  readonly content: ToolContent[];

  constructor(content: ToolContent[]) {
    this.content = content;
  }
}

export interface Tool {
  name: string;
  description: string;
  fields: Fields;
  isReadOnly: boolean;
  run(cutroom: Cutroom, args: Record<string, unknown>): unknown;
}

interface ToolDefinition<F extends Fields> {
  name: string;
  description: string;
  fields: F;
  /** Changes nothing in the project. */
  isReadOnly?: boolean;
  run(cutroom: Cutroom, args: Arguments<F>): unknown;
}

export const defineTool = <F extends Fields>({
  isReadOnly = false,
  run,
  ...definition
}: ToolDefinition<F>): Tool => ({
  ...definition,
  isReadOnly,
  run: (cutroom, args) => run(cutroom, args as Arguments<F>),
});

/** Most tools take this. */
export const projectField = optional(
  text("Project slug or name. Leave out for the project the person has open."),
);

/** Finds the project an agent means: by slug, by name, or else the one that is open. */
export function resolveProject({ store, editor }: Cutroom, reference?: string): string {
  const projects = store.list();
  if (reference) {
    const project =
      projects.find(({ slug }) => slug === reference) ??
      projects.find(({ name }) => name.toLowerCase() === reference.toLowerCase());
    if (project) return project.slug;
    const slugs = projects.map(({ slug }) => slug).join(", ") || "none";
    throw new Error(`No project "${reference}". There are: ${slugs}.`);
  }
  const current = projects.find(({ slug }) => slug === editor.slug) ?? projects[0];
  if (!current) throw new Error("There is no project yet. Use create_project.");
  return current.slug;
}

export const formatProblems = (problems: ClipProblem[]): string[] =>
  problems.map(({ clip, message }) => `${clip}: ${message}`);

export function answerPicture({ image, problems }: Picture): ToolAnswer {
  const content: ToolContent[] = [
    { type: "image", data: image.toString("base64"), mimeType: "image/jpeg" },
  ];
  if (problems.length) {
    content.push({ type: "text", text: `Problems:\n${formatProblems(problems).join("\n")}` });
  }
  return new ToolAnswer(content);
}
