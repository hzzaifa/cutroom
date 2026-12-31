import { h } from "./dom.ts";

const PATHS = {
  play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="2.4"/>',
  undo: '<path d="M6 3 3 6l3 3M3 6h6.5a3.5 3.5 0 0 1 0 7H7"/>',
  redo: '<path d="m10 3 3 3-3 3M13 6H6.5a3.5 3.5 0 0 0 0 7H9"/>',
  split: '<path d="M8 2v12M5.5 5 3 8l2.5 3M10.5 5 13 8l-2.5 3"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5"/>',
  magnet:
    '<path d="M4 3v5a4 4 0 0 0 8 0V3M4 5.5h2.5M9.5 5.5H12M6.5 3v5a1.5 1.5 0 0 0 3 0V3M4 3h2.5M9.5 3H12"/>',
  loop: '<path d="M3 7a3 3 0 0 1 3-3h6M10 2l2 2-2 2M13 9a3 3 0 0 1-3 3H4M6 14l-2-2 2-2"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',
  unlock:
    '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>',
  eyeOff:
    '<path d="M2 2l12 12M6 4a7 7 0 0 1 2-.5c4 0 6.5 4.5 6.5 4.5a12 12 0 0 1-1.7 2.2M3.5 5.7A12 12 0 0 0 1.5 8S4 12.5 8 12.5c.8 0 1.5-.2 2.2-.4"/>',
  sound: '<path d="M2.5 6v4H5l3 2.5v-9L5 6zM10.5 6a3 3 0 0 1 0 4M12.5 4.5a5.5 5.5 0 0 1 0 7"/>',
  mute: '<path d="M2.5 6v4H5l3 2.5v-9L5 6zM11 6.5l3 3M14 6.5l-3 3"/>',
  plug: '<path d="M6 2.5v3M10 2.5v3M4.5 5.5h7V8a3.5 3.5 0 0 1-7 0zM8 11.5V14"/>',
  back: '<path d="M13 8H3.5M7.5 4l-4 4 4 4"/>',
  panelLeft: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M6.5 3v10"/>',
  panelRight: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M9.5 3v10"/>',
  help: '<circle cx="8" cy="8" r="5.8"/><path d="M6.4 6.5a1.7 1.7 0 1 1 2.4 1.6c-.5.2-.8.6-.8 1.1M8 11.2v.1"/>',
  more: '<path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2.2"/>',
  theme:
    '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11a5.5 5.5 0 0 0 0-11z" fill="currentColor"/>',
  note: '<path d="M3 3h10v7.5H8L5 13v-2.5H3z"/>',
};

export type IconName = keyof typeof PATHS;

export const icon = (name: IconName): string =>
  `<svg viewBox="0 0 16 16" aria-hidden="true">${PATHS[name]}</svg>`;

export const iconButton = (
  name: IconName,
  title: string,
  onclick: (event: MouseEvent) => void,
  className = "",
): HTMLButtonElement =>
  h("button", { class: `icon ${className}`.trim(), title, html: icon(name), onclick });
