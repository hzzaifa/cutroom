import { expect, test } from "vitest";
import { checkArguments, number, objectSchema, optional, text } from "./schema.ts";

const FIELDS = { name: text("A name"), start: optional(number("In seconds")) };

test("optional fields are not required", () => {
  expect(objectSchema(FIELDS)).toMatchObject({ required: ["name"], additionalProperties: false });
});

test("says which arguments are missing or unknown", () => {
  expect(() => checkArguments(FIELDS, { name: "a", start: 1 })).not.toThrow();
  expect(() => checkArguments(FIELDS, {})).toThrow("Missing: name");
  expect(() => checkArguments(FIELDS, { name: "a", begin: 1 })).toThrow(
    "Unknown: begin. Takes: name, start",
  );
});
