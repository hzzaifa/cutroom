import { emit } from "./events.ts";
import { editor, frameLength, snapToFrame } from "./state.ts";
import { reportUiState } from "./uiState.ts";

let animationFrame = 0;
let startedAt = 0;

export function seek(time: number): void {
  editor.time = Math.max(0, editor.isPlaying ? time : snapToFrame(time));
  void editor.player.seek(editor.time);
  emit("time");
  if (editor.isPlaying) startSound();
  else reportUiState();
}

/** The sound keeps the time: the picture follows what is heard. */
export function startSound(): void {
  startedAt = editor.time;
  void editor.sound.start(editor.project, editor.time);
}

export function togglePlayback(): void {
  if (editor.isPlaying) pause();
  else play();
}

export function play(): void {
  if (editor.isPlaying) return;
  if (editor.time >= editor.project.duration - frameLength()) editor.time = 0;
  editor.isPlaying = true;
  startSound();
  editor.player.playing = true;
  advance();
  emit("play");
  emit("time");
}

export function pause(): void {
  if (!editor.isPlaying) return;
  editor.isPlaying = false;
  cancelAnimationFrame(animationFrame);
  editor.sound.stop();
  editor.time = snapToFrame(editor.time);
  editor.player.time = editor.time;
  editor.player.setPlaying(false);
  reportUiState();
  emit("play");
  emit("time");
}

function advance(): void {
  animationFrame = requestAnimationFrame(advance);
  const heard = editor.sound.now();
  if (heard === null) return;
  const time = Math.max(startedAt, heard);
  const { duration } = editor.project;
  if (time < duration) {
    editor.time = time;
    void editor.player.seek(time);
    emit("time");
  } else if (editor.isLooping) {
    editor.time = 0;
    editor.sound.stop();
    startSound();
  } else {
    editor.time = duration;
    pause();
  }
}
