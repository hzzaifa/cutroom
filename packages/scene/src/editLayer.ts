import type { LayerEdit } from "@cutroom/contracts/operations";
import { textToHtml } from "./html.ts";
import { patchStyleAttribute } from "./inlineStyle.ts";
import { findLayers, findTextRange, isSelfClosing, type SourceLayer } from "./layers.ts";

const VOID_ELEMENT = /^(br|img|input|hr|source)$/;

/** Changes one element in a scene's source. Everything around it stays exactly as written. */
export function editLayer(source: string, n: number, { text, style, remove }: LayerEdit): string {
  const layer = findLayers(source)[n];
  if (!layer) {
    throw new Error(
      `This scene has no layer ${n}. Read the scene again: layer numbers shift when elements are added or removed.`,
    );
  }
  if (remove) return removeLayer(source, layer);

  let result = source;
  /* The text comes after the attributes, so changing it first keeps the layer's offsets valid. */
  if (text != null) result = setText(result, layer, text);
  if (style) {
    const attributes = patchStyleAttribute(layer.attributes, style);
    const attributesEnd = layer.nameEnd + layer.attributes.length;
    result = result.slice(0, layer.nameEnd) + attributes + result.slice(attributesEnd);
  }
  return result;
}

function setText(source: string, layer: SourceLayer, text: string): string {
  const range = findTextRange(source, layer);
  if (!range) {
    throw new Error(
      `Layer ${layer.n} (<${layer.tag}>) holds other elements, so its text can't be set as one string. Edit the layers inside it.`,
    );
  }
  return source.slice(0, range[0]) + textToHtml(text) + source.slice(range[1]);
}

function removeLayer(source: string, layer: SourceLayer): string {
  const start = source.lastIndexOf("<", layer.nameEnd);
  return source.slice(0, start) + source.slice(findLayerEnd(source, layer));
}

/** Where the element's closing tag ends, counting nested elements of the same kind. */
function findLayerEnd(source: string, layer: SourceLayer): number {
  if (isSelfClosing(layer) || VOID_ELEMENT.test(layer.tag)) return layer.end;
  const sameTag = new RegExp(`<(/?)${layer.tag}\\b(?:"[^"]*"|'[^']*'|[^'">])*>`, "gi");
  sameTag.lastIndex = layer.end;
  let depth = 1;
  for (let match = sameTag.exec(source); match; match = sameTag.exec(source)) {
    if (match[1]) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (!depth) return sameTag.lastIndex;
  }
  throw new Error(`Layer ${layer.n} has no closing tag.`);
}
