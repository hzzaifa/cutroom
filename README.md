# Cutroom

A video editor that you and Claude use together. Claude writes shots as HTML. You get a timeline, a canvas and an export button, and you both see every change as it happens.

## Start

```bash
node bin/cutroom.mjs
```

That opens the editor in its own window (http://127.0.0.1:4747). To let Claude Code drive it, click **Connect an agent** at the top and run the command shown there once. After that, ask for a video in plain words.

Needs Node 22 or later, Google Chrome and ffmpeg. There is nothing to install and no build step.

## How it works

| Part | What it is |
|---|---|
| Scene | One shot, an HTML file in `projects/<name>/scenes/`. CSS animations, canvas, SVG and WebGL all work. |
| Clip | Something on the timeline: a scene, text, image, video, sound, shape or film. |
| Film | A finished ad page from somewhere else, such as `~/ads/src/*.html`, opened live and not copied. |
| Project | A folder: `project.json`, `scenes/`, `media/`, `renders/`. Plain files, saved as you edit. |

Scenes don't have a clock of their own. The editor tells them which moment to draw, so anything can be scrubbed, and the export draws the same frames as the preview. Exports open several headless Chromes, take a picture of each frame, and ffmpeg joins them with the sound.

## By hand

- Double-click a scene to go inside it: click an element to select it, drag to move it, double-click its words to retype them. Its animations appear as bars under the clip; drag them to change when things happen. Each edit changes only those characters in the scene's file.
- Drag clips to move them, their edges to trim (hold ⌥ on the right edge to push later clips along). S splits, ⌫ deletes, ⇧⌫ closes the gap, ⌘Z undoes your changes and Claude's.
- N pins a note to a moment. Tell Claude to go through your notes and it will answer each one.
- Drop files anywhere, or paste a path under Media, also to an `.html` ad.

## Film pages

A page can be opened as a film when it draws any frame on request: with `?render=0,1,2` in the address it draws each frame to a canvas, calls `toBlob` and posts it to `/frame/N`. A global `FILM = { width, height, fps, frames, T or at }` gives its size and named moments. Cutroom shows what the page draws. A finishing pass that runs after rendering, such as `film_look.sh`, is not part of the page and is not applied.

## Limits

- Undo history lasts until the server stops. The project itself is saved at every change.
- What is drawn inside a canvas or a film page can't be picked apart by hand; change it in code.
- The server only answers this computer.
- Git keeps only the sample video, `projects/cutroom-teaser`. Your own videos stay out of it; change `.gitignore` to include one.

## Files

`server/` store, scenes, media, exports, MCP tools and the guides Claude reads. `web/` the editor; `player.js` draws both the preview and the export. `test/run.mjs` runs the checks: `node test/run.mjs`.
