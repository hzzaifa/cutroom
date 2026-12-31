import { query } from "./dom.ts";

const SHOW_TIME = 2600;
const SHOW_ERROR_TIME = 6000;

let timer: number | undefined;

function show(message: string, className: string, duration: number): void {
  const element = query("#toast");
  element.textContent = message;
  element.className = className;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    element.className = "";
  }, duration);
}

export const toast = (message: string): void => show(message, "on", SHOW_TIME);

export const toastError = (error: unknown): void =>
  show(error instanceof Error ? error.message : String(error), "on error", SHOW_ERROR_TIME);
