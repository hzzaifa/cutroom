# Contributing

Bug reports, ideas and pull requests are all welcome. For something large, open an issue first so that we can agree on the shape of it.

## Setup

You need Node 22.18 or later, pnpm, Google Chrome and ffmpeg.

```bash
pnpm install
pnpm build
pnpm start
```

| Command            | What it does                                     |
| ------------------ | ------------------------------------------------ |
| `pnpm dev`         | Rebuilds the editor whenever you save            |
| `pnpm check`       | Types, tests, lint and formatting. CI runs this. |
| `pnpm fmt`         | Formats everything                               |
| `pnpm app`         | Runs the desktop app from the code               |
| `pnpm app:package` | Builds `Cutroom.app` in `apps/desktop/release`   |

The tests in `apps/server/test` start real browsers and export real videos, so they take about a minute.

## Before you open a pull request

- Run `pnpm check`.
- Add a test for a bug you fix, next to the code it is about.
- Say what changes for someone who uses Cutroom. For something you can see, add a picture.

[AGENTS.md](AGENTS.md) describes how the code is organised and written. By contributing you agree that your work is released under the [MIT license](LICENSE).
