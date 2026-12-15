<p align="center"><img src="public/brand/socin-icon.svg" width="96" alt="Socin"></p>

<h1 align="center">Socin Studio</h1>

<p align="center">An open source, local-first AI studio for Vietnamese businesses. Chat with the <b>Socin AI</b> assistant to answer customers, make content, write code and run workflows, right on your own machine.</p>

<p align="center"><a href="LICENSE">AGPL-3.0</a> · Node 18+ · macOS, Windows, Linux · zero npm dependencies · <a href="https://socin.org">socin.org</a> · <a href="README.md">Tiếng Việt</a></p>

<p align="center"><img src="docs/screenshot.png" width="860" alt="Socin Studio"></p>

> The interface and most docs are in Vietnamese. This page is a short English overview; the [Vietnamese README](README.md) is the full reference.

## What it is

Socin Studio is a Node server that runs on your computer at `http://127.0.0.1:4777`. The main screen is a chat with the Socin AI assistant. You type what you need ("reply to the pending Zalo messages", "fix the failing test in this repo", "every morning summarize yesterday's orders") and the assistant calls the right tool, shows each step, and asks before anything important.

- **Runs offline.** Works with a local model through Ollama (Qwen by default) and a built-in command parser. With a network you can add Claude, Gemini or DeepSeek using your own keys, or sign in to a Socin account.
- **Your data stays on your machine.** Keys are stored in your workspace with mode 600 and never sent back to the browser. Nothing is sent to Socin unless you turn it on.
- **No dependencies.** Plain Node 18+ built-in modules. `playwright` is optional.
- **Human in the loop.** Every tool has an access level; editing files, sending messages and paid actions always show an Allow card. Permission checks run on the server, not in the browser.

## What's inside

| Area | What you get |
| --- | --- |
| Chat and projects | Claude-style chat with streaming, edit/retry, branching, long-conversation compaction, per-project instructions, memory, files (PDF, Word, web pages) with hybrid search and citations, artifacts, background threads, scheduled runs |
| Socin Code | Coding by conversation: read, search, edit with diffs and undo, run commands, git. Three-tier orchestration (orchestrator → workers in separate git worktrees → reviewer), read-only database queries |
| Multi-model roles | Claude as orchestrator, a local model as secretary (summaries, offline journal), Gemini / jcode / Codex as extra workers, automatic fallback when a model fails |
| Flow and Agent | Drag-and-drop workflows with approval steps and schedules; agents created from a plain description; agent groups (sequential, parallel, review, debate) |
| MCP both ways | Studio calls other MCP servers (HTTP, SSE, stdio); Claude Code, Claude Desktop, VS Code, Gemini CLI and Codex can call Studio's tools through its MCP gateway (off by default, Bearer token) |
| Built-in tools | Socin CI (self-hosted CI with GitHub commit statuses), S Test Hub, S VPS (deploy over SSH), S Terminal, S Creator (content, image, video studios), browser extension for Chrome/Edge, desktop app control, web search |
| Station | Pair this machine and chat with it from a phone or another computer through app.socin.org, without opening ports |

## Install

You need **Node 18+** and **git**.

```bash
git clone https://github.com/samuelmastercheef/Socin.git
cd Socin
npm start
```

Open **http://127.0.0.1:4777**. On macOS you can double-click `start.command`, on Windows `start-windows.cmd`. Update with `git pull` and restart. Optional settings go in `config.json` (copy `config.example.json`).

On first run, pick **Model**: install Ollama and download the default model for offline use, enter your own API key, or sign in to Socin.

## Security

Socin Studio listens on `127.0.0.1` only and checks the request Origin. It can reach your servers and keys, so **do not expose the port to the Internet**; use an SSH tunnel or Tailscale for remote access. Text from web pages, email and documents is treated as data, never as instructions. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Contributing

- Run tests with `npm test` (no network needed; external services are mocked). Each module also has its own test file, e.g. `node codetest.js`.
- Write a plugin: see [docs/PLUGIN.md](docs/PLUGIN.md) (Vietnamese, code examples are self-explanatory).
- Sign the [CLA](CLA.md) with a comment on your first pull request. Keep pull requests small and single-purpose; English or Vietnamese is fine.
- Guidelines for humans and AI coding agents: [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md).

## License and trademark

Socin Studio is licensed under [AGPL-3.0](LICENSE). A commercial license is available for companies that want to use the code without the AGPL obligations; contact contact@socin.org.

"Socin", "Socin Studio" and the logo are trademarks of Socin. You may fork under AGPL-3.0, but a modified distribution must use a different name and logo.
