# JoTeX

A realtime LaTeX scratchpad and practice worksheet that lives next to your AI chat. You write math with a live preview; the AI reads your raw LaTeX and marks the exact spot where something goes wrong.

![JoTeX demo: typing LaTeX with auto-pairing, then AI feedback landing on the exact text](docs/img/demo.gif)

**Live demo (no AI needed):** https://techmanskijonas.github.io/JoTeX/ · **Connector URL:** `https://jotex.jonas4.workers.dev/mcp`

## Install (pick one, no cloning, no editing files)

[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_JoTeX-0098FF?logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=jotex&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fjotex.jonas4.workers.dev%2Fmcp%22%7D) [![Add to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en/install-mcp?name=jotex&config=eyJ1cmwiOiJodHRwczovL2pvdGV4LmpvbmFzNC53b3JrZXJzLmRldi9tY3AifQ%3D%3D)

| Where | One step |
|---|---|
| **Claude** (web, desktop, mobile) | [Settings → Connectors](https://claude.ai/customize/connectors) → **Add custom connector** → paste `https://jotex.jonas4.workers.dev/mcp` → **No sign-in**. Then say: *"Open a JoTeX scratchpad"* or *"Make me a worksheet on integration by parts."* |
| **Claude Code** | `/plugin marketplace add TechmanskiJonas/JoTeX` then `/plugin install jotex@jotex` (connector plus the tutor skill). Connector only: `claude mcp add --transport http jotex https://jotex.jonas4.workers.dev/mcp`. The terminal cannot show the panel, so tool results include a link that opens in a browser tab. |
| **ChatGPT** | Settings → Apps → Advanced settings → turn on **Developer mode**, then create an app with the URL and no authentication. |
| **Claude skill only** | Download `jotex-tutor.zip` from [Releases](../../releases), then Customize → Skills → upload. Pair it with the connector for the full loop. |
| **Other MCP clients** | Add the same URL as a remote (Streamable HTTP) server. It is also listed in the [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.TechmanskiJonas/jotex) as `io.github.TechmanskiJonas/jotex`. Clients that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) show the panel; others get text plus a link. |
| **No setup at all** | Open the [live demo](https://techmanskijonas.github.io/JoTeX/). Scratchpad works offline in your browser. Worksheets load from a link. |

[About](https://jotex.jonas4.workers.dev/about) · [Privacy](https://jotex.jonas4.workers.dev/privacy) · [Report a problem](https://github.com/TechmanskiJonas/JoTeX/issues/new)

## What you get

- **A real LaTeX editor in a textbox.** Auto-pairs `$ ( [ { \[ \( \left( \begin{env}`, steps over closers, wraps selections, jumps between arguments with **Tab**, opens `\[ \]` onto three lines, `\` autocomplete with rendered symbols, working undo/redo, syntax colours, and soft-keyboard support. See [`tests/keystroke-cases.js`](tests/keystroke-cases.js) for the exact behaviour, enforced in CI.
- **Line numbers** with the current line highlighted (toggle in the block's ⋯ menu), and a ⋯ menu on every code block: copy, download `.tex`, undo, redo, select all, clear.
- **LaTeX reference** (book icon): searchable symbols and structures with rendered previews; click to insert at the cursor.
- **Live preview** (MathJax 3, vendored, no CDN): inline and display math, environments, `\\` line breaks, `%` comments, `\%` and friends, per-pad `\newcommand` macros, error messages under the preview, and click-to-jump from preview to source.
- **Two pad types** in one history list (like your chat list): **Scratchpad** and **Problem set** (a card per problem). Pin, search, `Ctrl/Cmd+K` to switch.
- **Anchored AI feedback.** The AI sends `{problem_id, anchor, severity, message}`. You see a numbered note, a wavy underline on that text in the editor, and an outline on the matching spot in the preview. If you edit the text away: "marked text no longer found". Notes are dismissible.
- **Built for a side panel.** Drag the Claude panel anywhere from about 320px up. Under 560px it becomes one column with Write / Preview / Split; at 1000px+ a permanent history rail appears. Dark by default; inside Claude it follows the host's theme. `Ctrl/Cmd+S` saves now. **Check my work** sends one message, so you rarely need the main chat.
- **Export:** copy as text, download `.tex`, print to PDF.
- **Feedback** (⋯ → Feedback) opens a pre-filled GitHub issue: bug / idea / other, with optional system info you can preview. The AI can also give you a link via `feedback_link`.

## How the tutoring loop works

1. The AI calls `create_worksheet` (title, problems). The panel opens.
2. You type answers. They autosave to the pad (debounced).
3. You press **Check my work** (or just say you're done). The AI calls `get_work` and reads your raw LaTeX.
4. The AI calls `add_feedback`. Notes appear live; no page reload.
5. You fix, repeat, or ask for harder problems (`add_problems`).

Tools: `open_scratchpad`, `create_worksheet`, `get_work`, `add_feedback`, `clear_feedback`, plus `add_problems`, `seed_work` (pre-fill answer boxes; never overwrites student work without consent) and `open_pad`. The panel uses a few app-only tools that are hidden from the model.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Claude / any MCP Apps host"]
    AI["AI + jotex-tutor skill"]
    Panel["JoTeX panel (sandboxed iframe)"]
  end
  Web["Static web app (GitHub Pages or Worker assets)"]
  subgraph CF["Cloudflare Worker"]
    MCP["/mcp  (MCP server, stateless)"]
    API["/api  (REST, rate limited)"]
    DO[("Durable Object per pad\nSQLite, 30-day expiry")]
  end
  AI -- "tool calls" --> MCP
  Panel -- "app-only tool calls via host" --> MCP
  Web -- "fetch" --> API
  MCP --> DO
  API --> DO
```

- `web/`: the whole front end as plain ES modules, **no build step**. `editor/` (keystroke engine, highlighter, autocomplete), `render/` (renderer + MathJax loader), `app/` (library, pad views, sync, MCP Apps bridge).
- `worker/`: `index.js` router, `mcp.js` protocol and tools, `model.js` pure pad logic and limits, `pad.js` the Durable Object.
- `plugin/` and `.claude-plugin/`: the Claude Code plugin, marketplace manifest and the skill.
- `tests/`: unit tests (engine, renderer, model, packaging) and Playwright tests (editor, app at 320/390/800/1280 px, a fake MCP Apps host).

## Privacy and data

Short version: no accounts, no analytics, no IP addresses stored. A shared pad is readable and editable by anyone who has its link (128-bit random id) and is **deleted 30 days after its last activity**. Scratchpads and problem sets you create in the web app stay in your browser until you press **Copy share link**. Full details: [PRIVACY.md](PRIVACY.md).

## Run it yourself

```bash
git clone https://github.com/TechmanskiJonas/JoTeX && cd JoTeX
npm ci
npm run dev          # local Worker + site at http://localhost:8787
npm run test:all     # unit + browser + worker tests (needs Playwright's Chromium)
```

Deploy your own copy: connect the repo to Cloudflare Workers (or run `npx wrangler deploy`). The free plan is enough: Durable Objects use SQLite storage, and writes are debounced. Point the connector URL, `API` in `web/app/main.js` and the links in the skill at your Worker.

## Status

Tested in CI: the keystroke cases, renderer, Worker REST and MCP endpoints, and the panel inside a sandboxed iframe against a fake MCP Apps host (theme variables, live feedback, Check my work, inline-to-fullscreen). Used in the Claude web and desktop apps. **Not yet verified in ChatGPT**; the server sends both the MCP Apps metadata and the ChatGPT Apps SDK aliases. Please open an issue with what you see.

## License

MIT. MathJax (Apache-2.0) is vendored in `web/vendor/`.
