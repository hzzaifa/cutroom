import type { StylePatch } from "@cutroom/contracts/operations";

type Declaration = [property: string, value: string];

const toKebabCase = (name: string): string =>
  name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** Splits on semicolons that are not inside quotes or brackets, as in `url("a;b.png")`. */
function parseDeclarations(style: string): Declaration[] {
  const declarations: Declaration[] = [];
  let current = "";
  let depth = 0;
  let quote = "";
  for (const char of `${style};`) {
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;

    if (char !== ";" || depth || quote) {
      current += char;
      continue;
    }
    const colon = current.indexOf(":");
    if (colon > 0) {
      declarations.push([current.slice(0, colon).trim(), current.slice(colon + 1).trim()]);
    }
    current = "";
  }
  return declarations;
}

function patchDeclarations(declarations: Declaration[], patch: StylePatch): Declaration[] {
  const result = declarations.map(([property, value]): Declaration => [property, value]);
  for (const [name, value] of Object.entries(patch)) {
    const property = toKebabCase(name);
    const index = result.findIndex(([existing]) => existing.toLowerCase() === property);
    const existing = result[index];
    if (value == null || value === "") {
      if (existing) result.splice(index, 1);
    } else if (existing) existing[1] = String(value);
    else result.push([property, String(value)]);
  }
  return result;
}

/** Changes the style attribute inside a tag's attribute text, and nothing else in it. */
export function patchStyleAttribute(attributes: string, patch: StylePatch): string {
  const match = attributes.match(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const current = (match?.[1] ?? match?.[2] ?? "").replace(/&quot;/g, '"');
  const style = patchDeclarations(parseDeclarations(current), patch)
    .map((declaration) => declaration.join(": "))
    .join("; ")
    .replace(/"/g, "&quot;");
  const attribute = style ? ` style="${style}"` : "";
  if (match?.index === undefined) return attribute + attributes;
  return (
    attributes.slice(0, match.index) + attribute + attributes.slice(match.index + match[0].length)
  );
}
