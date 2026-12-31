/** Describes a tool's arguments once: as JSON Schema for the agent, and as a type for our code. */

type JsonSchema = Record<string, unknown>;

export interface Field<Value, IsOptional extends boolean = false> {
  schema: JsonSchema;
  isOptional: IsOptional;
  /** Only there for the type. Never set. */
  value?: Value;
}

export type Fields = Record<string, Field<unknown, boolean>>;

type ValueOf<F> = F extends Field<infer Value, boolean> ? Value : never;
type OptionalKeys<F extends Fields> = {
  [K in keyof F]: F[K]["isOptional"] extends true ? K : never;
}[keyof F];

export type Arguments<F extends Fields> = {
  [K in Exclude<keyof F, OptionalKeys<F>>]: ValueOf<F[K]>;
} & { [K in OptionalKeys<F>]?: ValueOf<F[K]> };

const required = <Value>(schema: JsonSchema): Field<Value> => ({ schema, isOptional: false });

export const optional = <Value>(field: Field<Value>): Field<Value, true> => ({
  schema: field.schema,
  isOptional: true,
});

export const text = (description: string) => required<string>({ type: "string", description });

export const choice = <const Option extends string>(description: string, options: Option[]) =>
  required<Option>({ type: "string", description, enum: options });

export const number = (description: string) => required<number>({ type: "number", description });

export const flag = (description: string) => required<boolean>({ type: "boolean", description });

/** An object whose fields a guide describes. They are checked where they are used. */
export const anyObject = <Value extends object>(description: string) =>
  required<Value>({ type: "object", description, additionalProperties: true });

export const listOf = <Value>(item: Field<Value, boolean>, description?: string) =>
  required<Value[]>({ type: "array", items: item.schema, description });

export const objectSchema = (fields: Fields) => ({
  type: "object" as const,
  properties: Object.fromEntries(
    Object.entries(fields).map(([name, { schema }]) => [name, schema]),
  ),
  required: Object.keys(fields).filter((name) => !fields[name]?.isOptional),
  additionalProperties: false,
});

export const object = <F extends Fields>(fields: F) => required<Arguments<F>>(objectSchema(fields));

/** Agents correct themselves when they are told what is wrong. */
export function checkArguments(fields: Fields, args: Record<string, unknown>): void {
  const { required: needed } = objectSchema(fields);
  const missing = needed.filter((name) => args[name] === undefined);
  if (missing.length) throw new Error(`Missing: ${missing.join(", ")}`);
  const unknown = Object.keys(args).filter((name) => !Object.hasOwn(fields, name));
  if (unknown.length) {
    throw new Error(
      `Unknown: ${unknown.join(", ")}. Takes: ${Object.keys(fields).join(", ") || "nothing"}`,
    );
  }
}
