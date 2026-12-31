/** What to call an element in the layer list: its data-name, else its id, first class or tag. */
export const nameOfElement = (element: Element): string =>
  element.getAttribute("data-name") ||
  element.id ||
  element.getAttribute("class")?.trim().split(/\s+/)[0] ||
  element.tagName.toLowerCase();
