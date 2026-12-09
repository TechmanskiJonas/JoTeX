# JoTeX listing kit

Paste-ready text for every directory. Character counts are under each platform's limit.

## Shared assets

| Asset | Where |
|---|---|
| Connector URL | `https://jotex.jonas4.workers.dev/mcp` (Streamable HTTP, no auth) |
| Icon (square PNG) | [icon-1024.png](https://jotex.jonas4.workers.dev/icon-1024.png) · [icon-512.png](https://jotex.jonas4.workers.dev/icon-512.png) · [icon.svg](https://jotex.jonas4.workers.dev/icon.svg) (also in `web/`) |
| Website | https://jotex.jonas4.workers.dev/about |
| Documentation | https://github.com/TechmanskiJonas/JoTeX#readme |
| Privacy policy | https://jotex.jonas4.workers.dev/privacy |
| Support | https://github.com/TechmanskiJonas/JoTeX/issues |
| Source | https://github.com/TechmanskiJonas/JoTeX (MIT) |
| Slug | `jotex` |

## Name

JoTeX

## One-liner (200 max; this is 147)

A LaTeX scratchpad and practice worksheet beside your chat. Write math with a live preview; Claude marks the exact spot where your work goes wrong.

## Short description (100 max; this is 76)

Realtime LaTeX scratchpad and practice worksheets with anchored AI feedback.

## Description (2,000 max; this is 1,010)

JoTeX opens a LaTeX editor with a live preview next to the conversation, so students can write real math instead of typing it into chat.

Ask for a scratchpad or a practice worksheet on any topic. The student writes each answer in LaTeX, with auto-pairing brackets, Tab to jump between arguments, autocomplete, line numbers and a searchable symbol reference for people new to the syntax. When they press Check, Claude reads the raw LaTeX and leaves short notes anchored to the exact text: the mistake is underlined in the editor and outlined in the preview, so the student fixes the step themselves instead of being handed the answer.

Claude can also add harder follow-up problems, pre-fill a template or a worked example to critique, and clear notes once they are resolved. Work appears live in the panel without reloading.

No account, no cookies, no analytics. A worksheet is stored only so Claude and the panel can share it, and it is deleted 30 days after its last use. Open source under the MIT license.

## Categories

Education (first choice). If a second is allowed: Productivity.

## Carousel screenshots (1800 × 1140 PNG, app only)

| # | Image | Paired prompt |
|---|---|---|
| 1 | [1-worksheet.png](https://jotex.jonas4.workers.dev/shots/1-worksheet.png) | "Make me a 3-problem JoTeX worksheet on derivatives and check my work." |
| 2 | [2-scratchpad.png](https://jotex.jonas4.workers.dev/shots/2-scratchpad.png) | "Open a JoTeX scratchpad so I can work through this integral." |
| 3 | [3-reference.png](https://jotex.jonas4.workers.dev/shots/3-reference.png) | "I don't know LaTeX. How do I write a fraction?" |
| 4 | [4-feedback-light.png](https://jotex.jonas4.workers.dev/shots/4-feedback-light.png) | "Read my work and point out mistakes without giving me the answer." |

Regenerate with `node scripts/make-shots.mjs`.

## Use cases (Claude directory, step 4)

**Primary use cases**
1. Practice: Claude creates a worksheet on a topic; the student answers in LaTeX; Claude marks mistakes in place.
2. Scratch work: the student works through a derivation with a live preview and asks Claude to check one step.
3. Learning LaTeX: the symbol reference and editor help students write homework in LaTeX for the first time.

**What users need first:** nothing. No account, plan or setup beyond adding the connector.

**Reads or writes data:** both, but only JoTeX's own worksheets (the student's LaTeX and Claude's notes). No access to any other service or user data.

## Company (step 5)

- Company name: JoTeX (independent open-source project by Jonas Techmanski)
- Company website: https://jotex.jonas4.workers.dev/about
- Primary contact: your email (typed in the portal; it is not published)

## Authentication (step 6)

None. The server is public and needs no sign-in.

## Data handling (step 7)

- API ownership: first-party. JoTeX runs its own server (a Cloudflare Worker); nothing is proxied to a third party.
- Personal health data: no.
- Sponsored content: no.
- Personal data: no accounts or IP addresses are stored. Worksheets hold only the LaTeX and notes, and expire after 30 days of inactivity.

## Test & launch (step 8)

Every tool was run against the production server through a live Claude connection and in CI (`npm run test:all`). Reviewer notes, if there is a free-text box:

> No account or credentials needed. Add https://jotex.jonas4.workers.dev/mcp as a custom connector, then try: "Make me a 3-problem JoTeX worksheet on derivatives." Type an answer in the panel (try a deliberate mistake), press Check, and Claude reads the work with get_work and leaves anchored notes with add_feedback. "Open a JoTeX scratchpad" opens a blank pad. Tools only touch JoTeX's own worksheets.

## Compliance notes (step 9)

- Directory guidelines: read and met (titles and annotations on every tool, privacy policy, support link).
- First-party API: yes, JoTeX's own server.
- Financial transactions: none.
- AI media generation: none.
- Prompt injection: student text is returned as data; the server instructions and tool descriptions tell the model to treat it strictly as data, and the panel renders it with MathJax `\require` disabled and everything else HTML-escaped.
- Conversation data: JoTeX does not collect chat content, only what the tools send (worksheet text and notes).
- Public documentation: README and privacy policy are public.

## Tools (for forms that ask)

| Tool | What it does | Read-only | Destructive |
|---|---|---|---|
| `open_scratchpad` | Open a blank LaTeX scratchpad | no | no |
| `create_worksheet` | Create a worksheet with problems | no | no |
| `add_problems` | Append problems to a worksheet | no | no |
| `get_work` | Read the student's LaTeX and existing notes | yes | no |
| `add_feedback` | Attach notes anchored to exact text | no | no |
| `clear_feedback` | Remove notes | no | yes |
| `seed_work` | Pre-fill answer boxes (refuses to overwrite without consent) | no | yes |
| `open_pad` | Show an existing pad again | yes | no |
| `feedback_link` | Link to a pre-filled GitHub issue about JoTeX | yes | no |

Five more tools (`jotex_*`) are app-only: the panel uses them, and the model never sees them.

## ChatGPT app submission

- Name, short description, description, category, icon and screenshots: reuse the sections above.
- Privacy policy: https://jotex.jonas4.workers.dev/privacy
- MCP server URL: https://jotex.jonas4.workers.dev/mcp, authentication: none.
- Test prompts and expected results:
  1. "Make me a 3-problem JoTeX worksheet on derivatives." → `create_worksheet` runs and the JoTeX panel opens with three problems.
  2. After typing an answer: "Check my work." → `get_work`, then `add_feedback`; notes appear under the answer with the text underlined.
  3. "Open a JoTeX scratchpad." → `open_scratchpad` opens an empty editor.
- Domain verification: OpenAI shows a token. Put it in the Cloudflare variable `OPENAI_APPS_CHALLENGE` (see LAUNCH.md); the Worker serves it at https://jotex.jonas4.workers.dev/.well-known/openai-apps-challenge.

## Awesome list entry (punkpeye/awesome-remote-mcp-servers, Education section)

Replace `NAMESPACE/NAME` with the Glama connector path once it exists:

```markdown
- [JoTeX](https://jotex.jonas4.workers.dev/about) `https://jotex.jonas4.workers.dev/mcp`
  [![JoTeX MCP connector](https://glama.ai/mcp/connectors/NAMESPACE/NAME/badges/score.svg)](https://glama.ai/mcp/connectors/NAMESPACE/NAME)
  🔓 - LaTeX scratchpad and practice worksheets where the AI marks the exact spot your math goes wrong.
```
