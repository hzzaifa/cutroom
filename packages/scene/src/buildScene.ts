import type { PropValue } from "@cutroom/contracts/project";
import type { SceneConfig } from "@cutroom/contracts/runtime";
import { textToHtml } from "./html.ts";
import { findLayers } from "./layers.ts";
import { readProps } from "./props.ts";

export interface SceneFont {
  family: string;
  url: string;
}

export interface BuildSceneOptions {
  source: string;
  /** Values set on the clip. The scene's own defaults fill in the rest. */
  props?: Record<string, PropValue>;
  config: Omit<SceneConfig, "props">;
  fonts?: SceneFont[];
  /** Address of the script that takes over the scene's clock. It must run before the scene's code. */
  runtimeUrl: string;
}

const BASE_CSS =
  "html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}*{box-sizing:border-box}";

/** Turns a scene's source into a page the player can load. */
export function buildScene(options: BuildSceneOptions): string {
  const { source, props = {}, config, fonts = [], runtimeUrl } = options;
  const values = resolveProps(source, props);
  const body = fillProps(numberLayers(source), values);
  const head = [
    '<meta charset="utf-8">',
    `<style>${fonts.map(fontFace).join("")}${cssVariables(values)}${cueVariables(config.moments.cues)}${BASE_CSS}</style>`,
    `<script>window.__cutroomConfig=${toInlineJson({ ...config, props: values })}</script>`,
    `<script src="${runtimeUrl}"></script>`,
  ].join("");
  return insertHead(body, head);
}

function resolveProps(source: string, props: Record<string, PropValue>): Record<string, PropValue> {
  const values: Record<string, PropValue> = {};
  for (const [name, definition] of Object.entries(readProps(source))) {
    values[name] = definition.value;
  }
  return { ...values, ...props };
}

/** Marks each element with its number, so a click on the canvas leads back to the source. */
function numberLayers(source: string): string {
  let result = "";
  let position = 0;
  for (const layer of findLayers(source)) {
    result += `${source.slice(position, layer.nameEnd)} data-cr="${layer.n}"`;
    position = layer.nameEnd;
  }
  return result + source.slice(position);
}

/** Fills `{{name}}` in markup and styles. Scripts read `scene.props` instead. */
function fillProps(source: string, values: Record<string, PropValue>): string {
  const blocks = source.split(/(<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>)/i);
  return blocks
    .map((block) => {
      if (/^<script/i.test(block)) return block;
      const isStyle = /^<style/i.test(block);
      return block.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (placeholder, name: string) => {
        const value = values[name];
        if (value === undefined) return placeholder;
        return isStyle ? String(value) : textToHtml(value);
      });
    })
    .join("");
}

const fontFace = ({ family, url }: SceneFont): string =>
  `@font-face{font-family:"${family}";src:url("${encodeURI(url)}");font-weight:100 900;font-display:block}`;

function cssVariables(values: Record<string, PropValue>): string {
  const safe = Object.entries(values).filter(([, value]) => !/[;{}<]/.test(String(value)));
  return `:root{${safe.map(([name, value]) => `--${name}:${value}`).join(";")}}`;
}

/** `animation-delay: var(--cue-first-drop)` starts at the marker "First drop". */
function cueVariables(cues: Record<string, number>): string {
  const rules = Object.entries(cues).map(([name, time]) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return slug && `--cue-${slug}:${time}s`;
  });
  return `:root{${rules.filter(Boolean).join(";")}}`;
}

/** Whether a scene has to be built again when a marker or the voice moves. */
export const usesMoments = (source: string): boolean => /--cue-|\b(cue|said|words)\b/.test(source);

const toInlineJson = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c");

function insertHead(html: string, head: string): string {
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (tag) => tag + head);
  if (/<html\b/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (tag) => `${tag}<head>${head}</head>`);
  }
  return `<!doctype html><html><head>${head}</head><body>${html}</body></html>`;
}
