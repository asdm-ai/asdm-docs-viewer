# asdm-docs-viewer

A lightweight, self-hosted documentation viewer for browsing Markdown-based docs directories in the browser. Built with Express + marked + highlight.js, with a responsive mobile UI, shareable URLs, and persistent tree state.

> Status: early prototype. The docs root is currently hardcoded; making it configurable via CLI/env is the next planned change. See [Roadmap](#roadmap).

## Features

- **Sidebar file tree** with collapse/expand, persisted per-browser via `localStorage`
- **Markdown rendering** with GitHub-flavored markdown, syntax-highlighted code blocks, images, tables, blockquotes
- **URL hash routing** — shareable deep links (`/#/path/to/file.md`) so others land on the exact document
- **Mobile responsive** — hamburger menu, slide-out sidebar, auto-close on file select, wrapped code blocks (no horizontal page overflow)
- **SVG file-type icons** (folder / markdown / image / code / generic), no emoji, colored by type
- **Tree connector lines** and visual differentiation between expanded/collapsed directories
- **Forward/back history** via `hashchange` events

## Quick start

```bash
git clone git@github.com:asdm-ai/asdm-docs-viewer.git
cd asdm-docs-viewer
npm install
npm start
# Open http://localhost:5060
```

> Until the first npm release, the docs root is resolved relative to the parent directory (`../asdm-agentlink/docs`). Override is planned — see Roadmap.

## Configuration

Planned CLI surface (not yet implemented in this prototype):

```bash
docs-viewer <path-to-docs> --port 5060 --host 127.0.0.1 --open
```

Planned environment variables:

| Variable     | Default | Description                       |
| ------------ | ------- | --------------------------------- |
| `DOCS_ROOT`  | —       | Absolute path to the docs directory |
| `PORT`       | `5060`  | HTTP port                         |
| `HOST`       | `0.0.0.0` | Bind address                    |

## Tech stack

- Runtime: Node.js (>= 18)
- Server: Express
- Markdown: marked
- Syntax highlight: highlight.js
- Frontend: vanilla HTML/CSS/JS (no bundler, no framework)

## Roadmap

- [ ] Configurable docs root (CLI arg + env var), remove hardcoded path
- [ ] `bin/docs-viewer` CLI entry with `--port` / `--host` / `--open` / `--help`
- [ ] Publish as npm package (`npm i -g asdm-docs-viewer`)
- [ ] Dark mode theme toggle
- [ ] Optional `.docs-viewer.json` for per-repo customization (title, ignored globs, default expansion)
- [ ] Inline-bundle client (esbuild) for single-file distribution
- [ ] Optional Node SEA single-executable binary

### Not in scope

- Multi-root serving (serving multiple docs directories from one instance)
- Authentication / access control
- Full-text search across document bodies (filename filter only for now)

## Existing behaviors to preserve

- URL hash routing (`#/path/to/file.md`)
- `localStorage`-backed tree expansion state and last-active file

## License

MIT — see [LICENSE](./LICENSE).
