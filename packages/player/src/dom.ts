export function createElement<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  css: string,
  parent?: Node,
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.style.cssText = css;
  parent?.appendChild(element);
  return element;
}
