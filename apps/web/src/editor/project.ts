/** Keeps the project on the page the same as the one on the server. */
import { findAudibleClips } from "@cutroom/contracts/audible";
import type { Operation, OperationResults } from "@cutroom/contracts/operations";
import type { ProjectView } from "@cutroom/contracts/project";
import { toastError } from "../lib/toast.ts";
import { emit } from "./events.ts";
import { startSound } from "./playback.ts";
import { editor, findClip, frameLength, isLoaded } from "./state.ts";

let heldBack: ProjectView | null = null;

/** Shows a new version of the project. While a drag runs it waits, so nothing jumps away. */
export function acceptProject(project: ProjectView): void {
  if (editor.drags) {
    heldBack = project;
    return;
  }
  heldBack = null;
  const isFirst = !isLoaded();
  const soundBefore = isFirst ? "" : describeSound(editor.project);
  editor.project = project;
  editor.player.load(project);
  forgetDeletedClips();
  if (editor.time > project.duration && !editor.isPlaying) {
    editor.time = Math.max(0, project.duration - frameLength());
  }
  emit("change", { isFirst });
  void editor.player.seek(editor.time);
  if (editor.isPlaying && describeSound(project) !== soundBefore) startSound();
  document.title = `${project.name} · Cutroom`;
}

export function beginDrag(): void {
  editor.drags++;
}

export function endDrag(): void {
  editor.drags--;
  if (!editor.drags && heldBack) acceptProject(heldBack);
}

function forgetDeletedClips(): void {
  for (const id of editor.selection) if (!findClip(id)) editor.selection.delete(id);
  if (editor.openScene && !findClip(editor.openScene)) {
    editor.openScene = null;
    editor.layer = null;
  }
}

/** Changes when playback has to start its sound again. */
const describeSound = (project: ProjectView): string =>
  JSON.stringify(
    findAudibleClips(project).map((clip) => [
      clip.asset,
      clip.start,
      clip.dur,
      clip.in,
      clip.speed,
      clip.volume,
      clip.fadeIn,
      clip.fadeOut,
    ]),
  );

export interface ChangeOptions {
  label?: string;
  /** Repeated changes to one thing, such as typing, share a key and become one undo step. */
  key?: string;
}

/** Changes the project. When that fails it says why, and shows the project as it really is. */
export async function applyOperations<const Operations extends readonly Operation[]>(
  operations: Operations,
  options: ChangeOptions = {},
): Promise<OperationResults<Operations>> {
  try {
    const { out } = await editor.api.apply({ ops: [...operations], ...options });
    return out as OperationResults<Operations>;
  } catch (error) {
    toastError(error);
    acceptProject(await editor.api.project());
    throw error;
  }
}

/** For button clicks: a failure has already been shown. */
export function change(operation: Operation, options?: ChangeOptions): void {
  applyOperations([operation], options).catch(() => {});
}

interface PendingChange {
  next: { operation: Operation; options: ChangeOptions } | null;
  isBusy: boolean;
}

const pendingChanges = new Map<string, PendingChange>();

/** For values that change many times a second: sends the newest, and skips what it replaced. */
export async function changeLive(
  operation: Operation,
  options: ChangeOptions & { key: string },
): Promise<void> {
  const pending = pendingChanges.get(options.key) ?? { next: null, isBusy: false };
  pendingChanges.set(options.key, pending);
  pending.next = { operation, options };
  if (pending.isBusy) return;
  pending.isBusy = true;
  while (pending.next) {
    const { next } = pending;
    pending.next = null;
    await applyOperations([next.operation], next.options).catch(() => {});
  }
  pending.isBusy = false;
}
