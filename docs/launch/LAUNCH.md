# Launch checklist

Everything that can be automated is done in the repo. The steps below need a person, because each one needs your own account. Copy text from [LISTING.md](LISTING.md).

| # | Where | Who | Time | Needs |
|---|---|---|---|---|
| 0 | GitHub repo About box | you | 1 min | repo admin (blocked for Claude) |
| 1 | Release v0.3.0 → MCP Registry | you, one click | 1 min | then automatic (`.github/workflows/registry.yml`) |
| 2 | Claude Connectors Directory | you | ~20 min | a paid Claude plan |
| 3 | Claude plugin directory | you | ~10 min | step 2 submitted |
| 4 | ChatGPT apps | you, then optionally me | ~30 min + review | OpenAI account with identity verification |
| 5 | Glama | you, then me | ~5 min | GitHub sign-in |
| 6 | Awesome Remote MCP Servers | you | ~5 min | step 5 done |
| 7 | Smithery, mcp.so | you | ~5 min each | GitHub sign-in |
| 8 | PulseMCP, Docker, others | automatic | 0 | they import from the MCP Registry |

## 0. Repo About box

On https://github.com/TechmanskiJonas/JoTeX click the gear next to **About** and set:
- Description: `Realtime LaTeX scratchpad and practice worksheets with anchored AI feedback. MCP server + MCP Apps panel for Claude and ChatGPT.`
- Website: `https://jotex.jonas4.workers.dev/about`
- Topics: `mcp mcp-server mcp-apps latex math education tutoring claude chatgpt cloudflare-workers mathjax`

Glama, Smithery and the awesome lists show these.

## 1. Release v0.3.0

Open https://github.com/TechmanskiJonas/JoTeX/releases/new?tag=v0.3.0&target=main&title=JoTeX%200.3.0, press **Generate release notes**, then **Publish release**. The new tag starts two workflows: one attaches `jotex-tutor.zip` to the release, the other publishes `io.github.TechmanskiJonas/jotex` to the MCP Registry. Check the registry entry at https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.TechmanskiJonas/jotex.

## 2. Claude Connectors Directory

1. Open https://claude.ai/directory/manage → **Submit new** → **MCP connector**.
2. **Connection:** paste `https://jotex.jonas4.workers.dev/mcp`. Leave "Users connect to different URLs" off.
3. **Tools:** they sync on their own. Every tool already has a title and annotations.
4. **Listing, Use cases, Company, Authentication, Data handling:** paste from LISTING.md. Upload `icon-1024.png` and the four screenshots with their prompts.
5. **Test & launch:** tick the confirmation. Every tool has been run against production.
6. **Compliance:** read and tick the seven boxes; LISTING.md has a note for each.
7. Submit. Review questions go to the contact email; escalations to mcp-review@anthropic.com.

## 3. Claude plugin directory (connector + tutor skill)

1. Same portal, **Submit new** → **Plugin bundle**.
2. Repository: `TechmanskiJonas/JoTeX`. Plugin path: `plugin`. Branch: leave empty. Press **Validate**.
3. Data handling answers: personal data: no. Sends data elsewhere: no, only the declared JoTeX connector. Retention: worksheets are deleted 30 days after last use. Under 18: not targeted at minors specifically; students of any age may use it (answer per your own judgment).
4. Contact email, four acknowledgements, keep **GitHub push webhook** on, submit.

## 4. ChatGPT

1. Verify yourself as an individual (or organization) in the OpenAI Platform settings if you have not.
2. Open https://platform.openai.com/apps-manage (OpenAI has also called this flow "plugins"; if the link moved, use the **Submit** link in OpenAI's Apps SDK docs).
3. Create the app with MCP URL `https://jotex.jonas4.workers.dev/mcp`, no authentication. Use **Scan tools**.
4. **Domain verification:** copy the token OpenAI shows, then either
   - Cloudflare dashboard → Workers & Pages → **jotex** → Settings → **Variables and Secrets** → **Add** → Type **Text**, name `OPENAI_APPS_CHALLENGE`, value the token → **Deploy**. It is live within a minute, and pushes keep it (`keep_vars`). Or:
   - paste the token to Claude in the chat (it is a public value, not a secret) and it will be committed.
   Check: https://jotex.jonas4.workers.dev/.well-known/openai-apps-challenge shows the token.
5. Fill in the listing from LISTING.md (test prompts included) and submit for review.

## 5. Glama

1. Sign in at https://glama.ai with GitHub.
2. The repo is indexed from GitHub; `glama.json` already names you as maintainer, so **Claim** the server at https://glama.ai/mcp/servers (search "JoTeX"; if it is not there yet, use **Add Server** with the repo URL).
3. For the remote connector listing at https://glama.ai/mcp/connectors, add `https://jotex.jonas4.workers.dev/mcp`. If it asks to prove ownership by email, set a Cloudflare **Text** variable `GLAMA_MAINTAINER_EMAIL` the same way as in step 4 (served at `/.well-known/glama.json`, so use an address you are happy to publish).
4. Send Claude the connector's Glama URL. Claude adds the Glama badge to the About page and README, which the awesome list requires.

## 6. Awesome Remote MCP Servers

1. Star https://github.com/punkpeye/awesome-remote-mcp-servers (the list asks for this).
2. Open https://github.com/punkpeye/awesome-remote-mcp-servers/edit/main/README.md. GitHub forks it for you.
3. Paste the entry from LISTING.md into the Education section, in alphabetical order, with the real Glama path. Propose changes, then open the pull request.

## 7. Smithery and mcp.so

- **Smithery:** https://smithery.ai → sign in with GitHub → publish a server by URL: `https://jotex.jonas4.workers.dev/mcp`. If the scan fails, it can read `https://jotex.jonas4.workers.dev/.well-known/mcp/server-card.json`.
- **mcp.so:** https://mcp.so/submit → name JoTeX, the GitHub URL, the connector URL and the short description.

## Releasing a new version

1. Bump `VERSION` in `worker/mcp.js`, `server.json`, `plugin/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` (a test fails if they differ).
2. Merge to `main` (Cloudflare deploys), then create a GitHub release with tag `vX.Y.Z`. That attaches the skill zip and republishes to the MCP Registry. The plugin directory picks up the push through its webhook.
