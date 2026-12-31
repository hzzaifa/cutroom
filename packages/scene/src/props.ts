import type { PropDefinition, PropDefinitions, PropType } from "@cutroom/contracts/project";

const PROPS_BLOCK = /<script\b[^>]*\bdata-props\b[^>]*>([\s\S]*?)<\/script\s*>/i;

function guessType(value: unknown): PropType {
  if (typeof value === "number") return "number";
  return /^#[0-9a-f]{3,8}$/i.test(String(value)) ? "color" : "text";
}

/**
 * Reads what a person may change in a scene:
 * `<script type="application/json" data-props>{ "headline": { "value": "Hi" } }</script>`
 */
export function readProps(source: string): PropDefinitions {
  const json = source.match(PROPS_BLOCK)?.[1];
  if (json === undefined) return {};

  let block: Record<string, unknown>;
  try {
    block = JSON.parse(json);
  } catch (error) {
    throw new Error(`The scene's data-props block is not valid JSON: ${(error as Error).message}`, {
      cause: error,
    });
  }

  const definitions: PropDefinitions = {};
  for (const [name, entry] of Object.entries(block)) {
    const definition = (
      entry !== null && typeof entry === "object" ? entry : { value: entry }
    ) as PropDefinition;
    definitions[name] = { ...definition, type: definition.type || guessType(definition.value) };
  }
  return definitions;
}
