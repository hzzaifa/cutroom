/** How the editor looks. Kept here, because each project's address has browser storage of its own. */
import path from "node:path";
import { PREFERENCES, type Preference } from "@cutroom/contracts/api";
import { jsonFile } from "./jsonFile.ts";

const MAX_LENGTH = 2000;

export class Preferences {
  private readonly file;

  constructor(settingsDir: string) {
    this.file = jsonFile<string>(path.join(settingsDir, "preferences.json"));
  }

  read(): Record<string, string> {
    return this.file.read();
  }

  /** Any scene can call this, so it takes only what we know, and little of it. */
  set(name: Preference, value: string | null): void {
    if (!PREFERENCES.includes(name)) throw new Error("No such preference.");
    const { [name]: _, ...others } = this.file.read();
    if (value === null) return this.file.write(others);
    if (typeof value !== "string" || value.length > MAX_LENGTH) throw new Error("Bad value.");
    this.file.write({ ...others, [name]: value });
  }
}
