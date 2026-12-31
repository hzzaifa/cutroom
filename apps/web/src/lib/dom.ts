export function query<Result extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): Result {
  const element = root.querySelector<Result>(selector);
  if (!element) throw new Error(`Nothing on the page matches ${selector}`);
  return element;
}

export type Child = Node | string | null | undefined | false | Child[];

type Tags = HTMLElementTagNameMap;

type ElementProps<Tag extends keyof Tags> = {
  [Name in Exclude<keyof Tags[Tag], "style" | "children">]?: Tags[Tag][Name] | null;
} & {
  class?: string;
  /** Written as CSS. */
  style?: string;
  /** Markup of our own, such as icons. Never anything a person or an agent wrote. */
  html?: string;
  role?: string;
  "aria-label"?: string;
} & { [data: `data-${string}`]: string };

/** Creates an element: `h("button", { class: "button", onclick: save }, "Save")`. */
export function h<Tag extends keyof Tags>(
  tag: Tag,
  props: ElementProps<Tag> = {},
  ...children: Child[]
): Tags[Tag] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name === "class") element.className = String(value);
    else if (name === "style") element.style.cssText = String(value);
    else if (name === "html") element.innerHTML = String(value);
    else if (name in element) Object.assign(element, { [name]: value });
    else element.setAttribute(name, String(value));
  }
  element.append(...flatten(children));
  return element;
}

const flatten = (children: Child[]): (Node | string)[] =>
  children.flatMap((child) => {
    if (Array.isArray(child)) return flatten(child);
    return child == null || child === false ? [] : [child];
  });

/** For fields where Enter means done. */
export const blurOnEnter = (event: KeyboardEvent): void => {
  if (event.key === "Enter" && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur();
  }
};
