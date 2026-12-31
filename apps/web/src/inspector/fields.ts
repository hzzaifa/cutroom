/** The controls of the inspector. */
import { startDrag } from "../editor/drag.ts";
import { h, type Child } from "../lib/dom.ts";
import { roundTo } from "../lib/time.ts";

/** Fields that show a value which changes with the playhead. They are updated in place. */
let refreshers: (() => void)[] = [];

export const refreshFields = (): void => {
  for (const refresh of refreshers) refresh();
};

/** Runs whenever the fields are refreshed, until the inspector is drawn again. */
export const onRefresh = (refresh: () => void): void => {
  refreshers.push(refresh);
};

export const forgetFields = (): void => {
  refreshers = [];
};

export const section = (title: Child, ...content: Child[]): HTMLElement =>
  h("section", { class: "section" }, title && h("h3", {}, title), content);

export const fieldGrid = (...content: Child[]): HTMLElement => h("div", { class: "grid" }, content);

export const spaced = (content: Child): HTMLElement => h("div", { class: "spaced" }, content);

export interface NumberFieldOptions {
  label: string;
  title?: string;
  get(): number | null | undefined;
  set(value: number): void;
  step?: number;
  min?: number;
  max?: number;
  isWide?: boolean;
  /** Shown after the number. */
  extra?: Child;
}

/** Pixels of dragging for one step. */
const PIXELS_PER_STEP = 2;
const BIG_STEP = 10;

/** A number to type, to step with the arrow keys, or to change by dragging its label. */
export function numberField(options: NumberFieldOptions): HTMLElement {
  const { label, title, get, set, step = 1, min = -1e6, max = 1e6, isWide, extra } = options;
  const input = h("input", { inputMode: "decimal", title, "aria-label": title ?? label });

  const refresh = () => {
    if (document.activeElement === input) return;
    const value = get();
    input.value = value == null ? "" : String(roundTo(value, 3));
  };
  const commit = (value: number) => {
    const allowed = Math.min(max, Math.max(min, roundTo(value, 3)));
    input.value = String(allowed);
    set(allowed);
  };
  input.onchange = () => {
    const value = parseFloat(input.value);
    if (Number.isFinite(value)) commit(value);
    else input.value = String(roundTo(get() ?? 0, 3));
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter") input.blur();
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const direction = event.key === "ArrowUp" ? 1 : -1;
    const size = step * (event.shiftKey ? BIG_STEP : 1);
    commit((parseFloat(input.value) || 0) + direction * size);
  };
  const startScrub = (event: PointerEvent) => {
    const start = get() ?? 0;
    let last = start;
    startDrag(event, {
      move(dx) {
        const value = start + Math.round(dx / PIXELS_PER_STEP) * step;
        if (value === last) return;
        last = value;
        commit(value);
      },
    });
  };
  refresh();
  onRefresh(refresh);
  return h(
    "div",
    { class: `field scrub${isWide ? " wide" : ""}` },
    h("label", { onpointerdown: startScrub }, label),
    input,
    extra,
  );
}

type Option = string | [value: string, label: string];

interface SelectFieldOptions {
  label: string;
  options: readonly Option[];
  value: string;
  set(value: string): void;
  isWide?: boolean;
}

export function selectField({ label, options, value, set, isWide }: SelectFieldOptions) {
  const select = h(
    "select",
    {
      "aria-label": label,
      onchange: () => {
        set(select.value);
        select.blur();
      },
    },
    options.map((option) => {
      const [optionValue, text] = Array.isArray(option) ? option : [option, option];
      return h("option", { value: optionValue, selected: optionValue === value }, text);
    }),
  );
  return h("div", { class: `field${isWide ? " wide" : ""}` }, h("label", {}, label), select);
}

/** Any CSS colour as #rrggbb, which is all a colour picker understands. */
export function toHexColor(color: string): string {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return "#000000";
  context.fillStyle = "#000";
  context.fillStyle = color;
  const parsed = String(context.fillStyle);
  return parsed.startsWith("#") ? parsed : "#000000";
}

export function colorField(label: string, value: string, set: (value: string) => void) {
  const text = h("input", {
    value,
    spellcheck: false,
    "aria-label": label,
    onchange: () => {
      set(text.value);
      picker.value = toHexColor(text.value);
    },
  });
  const picker = h("input", {
    type: "color",
    value: toHexColor(value || "#ffffff"),
    "aria-label": `${label} picker`,
    oninput: () => {
      text.value = picker.value;
      set(picker.value);
    },
  });
  return h("div", { class: "field wide" }, h("label", {}, label), picker, text);
}

/** Wait for a pause in typing, in milliseconds. */
const TYPING_DELAY = 160;

export function textArea(label: string, value: string, set: (value: string) => void) {
  let timer: number | undefined;
  const area = h("textarea", {
    class: "area",
    value,
    "aria-label": label,
    oninput: () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => set(area.value), TYPING_DELAY);
    },
    onkeydown: ({ key }) => {
      if (key === "Escape") area.blur();
    },
  });
  return area;
}
