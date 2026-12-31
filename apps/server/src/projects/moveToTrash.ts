import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Comes with macOS since version 15. */
const MAC_TRASH = "/usr/bin/trash";
const ASK_FINDER =
  'on run argv\ntell application "Finder" to delete POSIX file (item 1 of argv)\nend run';

/** From where it can be put back. The desktop app has its own way. */
export async function moveToTrash(file: string): Promise<void> {
  try {
    if (process.platform !== "darwin") await run("gio", ["trash", file]);
    else if (fs.existsSync(MAC_TRASH)) await run(MAC_TRASH, [file]);
    else await run("osascript", ["-e", ASK_FINDER, file]);
  } catch (error) {
    throw new Error("Could not move it to the Trash. Nothing was deleted.", { cause: error });
  }
}
