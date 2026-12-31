# Working on Cutroom

A video editor that a person and an AI agent use at the same time. The server owns the projects. The editor and the agent both change them through the same operations.

## Where things are

| Folder               | What it is                                                                         |
| -------------------- | ---------------------------------------------------------------------------------- |
| `packages/contracts` | Types that the server and the editor share. No code that runs, except small rules. |
| `packages/scene`     | Turns a scene file into a page, and edits single elements in its source            |
| `packages/player`    | Draws a project at a moment. The preview and the export both use it.               |
| `apps/server`        | Projects, media, exports, HTTP routes and the MCP tools                            |
| `apps/web`           | The editor, and the page that exports are drawn in                                 |
| `apps/desktop`       | The Mac app: a window, the server, a browser for drawing, and ffmpeg               |
| `projects`           | Videos. Git keeps only the sample.                                                 |

Dependencies point one way: `apps` use `packages`, and `player` and `scene` use only `contracts`.

## Rules that are easy to break

- **Every frame depends only on its time.** Never use the real clock, `Math.random()` or the previous frame while drawing. Exports draw frames out of order, in several browsers.
- **The preview and the export draw with the same code.** Change `packages/player`, not one of the two.
- **All changes to a project are operations** (`apps/server/src/projects/operations`). That is what makes undo, saving and live updates work for both sides.
- **Editing a scene by hand changes only the characters it has to.** Never print the whole file again.
- **The server only answers this computer.** `apps/server/src/http/requestGuard.ts` checks each request, and file paths go through `resolveInside`.
- **Scenes are code from strangers.** Each project has its own address (`apps/server/src/http/sites.ts`), and a scene can do whatever that address allows. Never let it read a path, reach another project or call the agent's tools. Check what a project file says in `checkProjectData`.

## How the code is written

- Strict TypeScript that Node runs directly: no enums, no parameter properties, no `any`. Import with the `.ts` extension.
- Packages export files by name (`@cutroom/player/player`). There are no index files that export everything again.
- Small functions and files, with one job each. Names say what something is, without abbreviations.
- Comments explain why, in plain words. Leave out what the code already says.
- The editor uses no framework: `h()` in `apps/web/src/lib/dom.ts` makes elements.
- Colours come from `apps/web/src/styles/themes.css`. A new theme is one more list there, and its name in `lib/theme.ts`.
- Text in the app is short and concrete, and doesn't name a particular agent.
- Tests sit next to the code. `apps/server/test` has the ones that run the whole thing.

Run `pnpm check` before you say that something is done.
