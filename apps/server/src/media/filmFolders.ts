import path from "node:path";
import { jsonFile } from "../jsonFile.ts";

/**
 * The folders outside a project that its film pages may be read from. A project names them in its
 * own file, which may come from somebody else, so that is not enough: importing the page here is
 * what allows it.
 */
export class FilmFolders {
  private readonly file;

  constructor(settingsDir: string) {
    this.file = jsonFile<string[]>(path.join(settingsDir, "film-folders.json"));
  }

  allows(projectDir: string, folder: string): boolean {
    return this.file.read()[projectDir]?.includes(folder) ?? false;
  }

  allow(projectDir: string, folder: string): void {
    const all = this.file.read();
    this.file.write({ ...all, [projectDir]: [...new Set([...(all[projectDir] ?? []), folder])] });
  }

  copy(fromProject: string, toProject: string): void {
    for (const folder of this.file.read()[fromProject] ?? []) this.allow(toProject, folder);
  }

  forget(projectDir: string): void {
    const { [projectDir]: _, ...others } = this.file.read();
    this.file.write(others);
  }
}
