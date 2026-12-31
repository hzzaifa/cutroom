# Security

## Report a problem

Please don't open a public issue. Use **Report a vulnerability** under [Security](https://github.com/hzzaifa/cutroom/security) on GitHub, which only the maintainers can see. Say what an attacker could do and how to repeat it, with a sample project if you have one.

Only the latest version gets fixes.

## What Cutroom protects

- The server listens on `127.0.0.1` only, and refuses requests that come from other websites.
- Projects may come from strangers. Opening one must never let its scenes read files outside of it, reach other projects or call the agent's tools.

A way around either of these is a security problem. These are not:

- A scene that changes its own project, uses the internet, or is slow.
- What an agent does that you connected yourself. It has the access that you gave it.
- Other programs on your computer. They can already read your files.
