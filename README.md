<p align="center">
  <img src="docs/brand/banner.jpg" alt="Cutroom: agents write, you cut" />
</p>

# Cutroom

A video editor that you share with an AI agent. The agent writes shots as HTML and puts them on a timeline. You watch it happen, move things around by hand, and export a finished video.

Everything runs on your computer. Works with any agent that speaks [MCP](https://modelcontextprotocol.io).

![The editor, with a scene open on the timeline](docs/editor.jpg)

## What it does

- **Shots are web pages.** A scene is one HTML file. CSS animations, canvas, SVG and WebGL all work.
- **The agent has a whole compositor.** Keyframes on everything, groups inside groups, masks, green screen, blend modes, adjustment layers, 3D tilt, cameras, glow, grain, speed ramps and freezes, on footage as well as drawn shots.
- **It hears.** On a Mac it finds every spoken word and every beat, so cuts, captions and animations land on them.
- **It can't wreck your film.** Lock the tracks you like and no agent can touch them. A version is kept before an agent begins, and it can check the whole film for mistakes.
- **You and the agent see the same thing.** Its changes appear in your timeline as it makes them, and yours are there when it looks. Undo works for both.
- **Hands on.** Trim, split and drag clips. Go inside a scene, click a word and retype it, or drag an animation to change when it happens. Only those characters of the file change.
- **Notes.** Press N to pin what you want changed to a moment. The agent works through your notes and answers each one.
- **What you see is what you export.** The preview and the export draw the same frames, as MP4, GIF or PNG.
- **Plain files.** A project is a folder with `project.json`, `scenes/` and `media/`. Edit it with anything.

## Get started

### Desktop app (macOS)

One app with everything inside it. There is no download yet, so build it once. You need [Node](https://nodejs.org) 22.18 or later and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/hzzaifa/cutroom.git
cd cutroom
pnpm install
pnpm app:package
```

Then drag `apps/desktop/release/mac-*/Cutroom.app` into Applications. It keeps videos in `Movies/Cutroom`; choose another folder under **File → Choose Projects Folder…**.

### From the terminal

This also needs Google Chrome and ffmpeg 5 or later.

```bash
pnpm install
pnpm build
pnpm start
```

The editor opens at http://127.0.0.1:4747, and videos are kept in `projects/`.

### Connect an agent

Click **Connect an agent**, copy the message and paste it to your agent, which then sets itself up. You can also copy the command, or a block for agents that use a config file:

```json
{
  "mcpServers": {
    "cutroom": {
      "command": "node",
      "args": ["/path/to/cutroom/bin/cutroom.mjs", "mcp"]
    }
  }
}
```

Then ask for a video in plain words: “Make a 12 second vertical ad for my coffee shop.” If Cutroom is closed, it opens by itself.

## How it works

| Word    | Meaning                                                                       |
| ------- | ----------------------------------------------------------------------------- |
| Scene   | One shot: an HTML file in the project's `scenes/` folder.                     |
| Clip    | Something on the timeline: a scene, text, image, video, sound, shape or film. |
| Film    | A finished web page that can draw any of its frames, opened live.             |
| Project | A folder with everything a video needs.                                       |

A scene has no clock of its own. The editor tells it which moment to draw, so it can be scrubbed like footage. An export opens several hidden browsers, takes a picture of every frame, and joins them with the sound in ffmpeg.

<details>
<summary><b>Opening a page as a film</b></summary>

A page can be a film when it draws any frame on request. With `?render=0,1,2` in its address, it draws each of those frames to a canvas, calls `toBlob`, and posts the result to `/frame/N`. A global `FILM = { width, height, fps, frames }` gives its size, and `T` or `at` its named moments. Ask your agent to import the page by its path.

</details>

### Settings

| Variable                            | What it changes                       |
| ----------------------------------- | ------------------------------------- |
| `CUTROOM_PORT`                      | The port, normally 4747               |
| `CUTROOM_HOME`                      | The folder with the projects          |
| `CUTROOM_FFMPEG`, `CUTROOM_FFPROBE` | Which ffmpeg to use                   |
| `CHROME`                            | Which Chrome to use from the terminal |

### Limits

- Undo history lasts until Cutroom closes. The project itself is saved at every change.
- What is drawn inside a canvas can't be picked apart by hand. Change it in the scene's code.
- The desktop app is built and tested on macOS with Apple silicon only.

### Safety

Cutroom only answers your own computer, and refuses requests from other websites.

Scenes are code, and they run as soon as a project shows up on the start page. Each project gets an address of its own, such as `my-video.localhost`, so the browser keeps its scenes away from your files, your other projects and the agent's tools. A scene can still change its own project, and use the internet like any web page: it could send away what is in that project.

Found a hole? [SECURITY.md](SECURITY.md) says how to report it.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, and [AGENTS.md](AGENTS.md) explains how the code is organised, for people as well as agents.

## License

[MIT](LICENSE). The desktop app also contains Electron and ffmpeg, which have licenses of their own. The ffmpeg that the build fetches is meant for your own use: it includes parts that may not be passed on. Swap it for a redistributable build before you give the app to others.
