import fs from "node:fs";
import path from "node:path";

/** A small file with settings. Empty until something is saved. */
export function jsonFile<Value>(file: string) {
  return {
    read(): Record<string, Value> {
      try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, Value>;
      } catch {
        return {};
      }
    },
    write(values: Record<string, Value>): void {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(values, null, 2));
    },
  };
}
