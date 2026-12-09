# JoTeX

JoTeX is a realtime LaTeX scratchpad and practice worksheet for learning math with Claude. You write answers in a real LaTeX editor with a live preview. Claude reads your raw LaTeX and marks the exact spot where something goes wrong, so you fix the step yourself instead of being handed the answer.

This plugin adds two things:

- **The JoTeX connector** (`https://jotex.jonas4.workers.dev/mcp`), which opens the editor panel and gives Claude tools to create worksheets, read your work and leave anchored notes.
- **The jotex-tutor skill**, which teaches Claude to diagnose rather than solve, keep notes short, and anchor each note to the exact text it is about.

Install in Claude Code:

```
/plugin install jotex --marketplace TechmanskiJonas/JoTeX
```

Try: "Make me a 4-problem JoTeX worksheet on derivatives", then press **Check** when you are done.

No account, no cookies, no analytics. Shared pads expire 30 days after last use. 
- Privacy policy: https://jotex.jonas4.workers.dev/privacy
- Source and issues: https://github.com/TechmanskiJonas/JoTeX
