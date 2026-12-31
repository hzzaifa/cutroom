/**
 * Scenes are HTML files that agents write and people edit by hand on the canvas. Everything here
 * reads the source text itself, so an edit can change a few characters and leave the rest alone.
 */

/** An element of a scene, found in its source. */
export interface SourceLayer {
  /** Position among the scene's elements, in source order. */
  n: number;
  tag: string;
  /** The text between the tag name and the closing bracket. */
  attributes: string;
  /** Where the tag name ends in the source. */
  nameEnd: number;
  /** Where the opening tag ends in the source. */
  end: number;
}

export interface LayerDescription {
  n: number;
  tag: string;
  name: string;
  text?: string;
}

/** Comments, doctypes and raw-text elements are matched whole, so nothing inside them counts. */
const TOKEN =
  /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style|textarea|title)\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

const NOT_LAYERS = new Set(["html", "head", "body", "meta", "link", "base"]);

export const isSelfClosing = (layer: SourceLayer): boolean => /\/\s*$/.test(layer.attributes);

export function findLayers(source: string): SourceLayer[] {
  const layers: SourceLayer[] = [];
  for (const match of source.matchAll(TOKEN)) {
    const tag = match[2];
    if (!tag || NOT_LAYERS.has(tag.toLowerCase())) continue;
    layers.push({
      n: layers.length,
      tag: tag.toLowerCase(),
      attributes: match[3] ?? "",
      nameEnd: match.index + 1 + tag.length,
      end: match.index + match[0].length,
    });
  }
  return layers;
}

/** Start and end of the text directly inside a layer, or null when it holds other elements. */
export function findTextRange(source: string, layer: SourceLayer): [number, number] | null {
  if (isSelfClosing(layer)) return null;
  const nextTag = /<(?!br\b)[^>]*>/gi;
  nextTag.lastIndex = layer.end;
  const match = nextTag.exec(source);
  const closing = new RegExp(`^</${layer.tag}\\s*>$`, "i");
  return match && closing.test(match[0]) ? [layer.end, match.index] : null;
}

export function readRawText(source: string, layer: SourceLayer): string | null {
  const range = findTextRange(source, layer);
  return range && source.slice(...range);
}

/** The name of the prop when a layer's whole text is one `{{prop}}`. */
export function readBoundProp(source: string, layer: SourceLayer): string | null {
  const text = readRawText(source, layer)?.trim();
  return text?.match(/^\{\{\s*([\w-]+)\s*\}\}$/)?.[1] ?? null;
}

const unescapeHtml = (text: string): string =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&amp;/g, "&");

function toPlainText(raw: string): string {
  const withBreaks = raw.replace(/\s*<br\s*\/?>\s*/gi, "\n").replace(/[ \t\r]*\n[ \t\r]*/g, "\n");
  return unescapeHtml(withBreaks).trim();
}

function readAttribute(layer: SourceLayer, name: string): string | undefined {
  return layer.attributes.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
}

export function describeLayers(source: string): LayerDescription[] {
  return findLayers(source).map((layer) => {
    const raw = readRawText(source, layer);
    const name =
      readAttribute(layer, "data-name") ||
      readAttribute(layer, "id") ||
      readAttribute(layer, "class")?.split(/\s+/)[0] ||
      layer.tag;
    return { n: layer.n, tag: layer.tag, name, text: raw?.trim() ? toPlainText(raw) : undefined };
  });
}
