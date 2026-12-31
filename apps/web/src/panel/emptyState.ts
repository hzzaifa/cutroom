import { h } from "../lib/dom.ts";

const PICTURES = {
  scenes:
    '<rect class="back" x="14" y="12" width="26" height="34" rx="4" transform="rotate(-10 27 29)"/><rect class="back" x="40" y="12" width="26" height="34" rx="4" transform="rotate(10 53 29)"/><rect x="26" y="7" width="28" height="40" rx="4"/><path d="M36 21v12l10-6z"/>',
  media:
    '<rect class="back" x="22" y="7" width="42" height="32" rx="4"/><rect x="14" y="14" width="42" height="32" rx="4"/><circle cx="25" cy="24" r="3"/><path d="m18 41 11-10 7 6 6-5 10 9"/>',
  notes:
    '<rect class="back" x="26" y="7" width="38" height="28" rx="6"/><path d="M20 15h32a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H33l-9 7v-7h-4a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6z"/><path d="M24 25h24M24 31h15"/>',
};

/** What a tab shows while it has nothing in it. */
export const emptyState = (picture: keyof typeof PICTURES, text: string): HTMLElement =>
  h(
    "div",
    { class: "empty" },
    h("span", { html: `<svg viewBox="0 0 80 54" aria-hidden="true">${PICTURES[picture]}</svg>` }),
    text,
  );
