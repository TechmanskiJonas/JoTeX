# Privacy and data handling

JoTeX has no accounts, no cookies, no analytics and no ads.

## What is stored

| Where | What | How long |
|---|---|---|
| **Your browser** (localStorage) | Your pads, pad list, preferences | Until you clear site data or delete the pad |
| **The server** (Cloudflare Durable Object, one per shared pad) | Pad title, problem statements, your LaTeX, AI feedback, macros, timestamps | **30 days after the last read or write**, then deleted automatically. **Delete pad** removes it immediately. |
| **Server logs** | Request path and status for debugging, kept by Cloudflare's standard Workers observability | Cloudflare's retention. JoTeX does not store IP addresses. The rate limiter keys on IP in memory only and keeps nothing. |


A pad reaches the server only when an AI creates it through the connector, or when you press **Copy share link**.

## Who can see a shared pad

Anyone who has its link. The pad id is 128 bits of randomness and cannot be listed or guessed. Treat the link like a private document link: do not post it publicly. Do not put names, grades, or personal information in worksheets.

## Limits

Pads are capped at 100 problems, 30,000 characters per answer, 400 notes, and 120 writes per minute. Requests are rate limited per IP.

## Content safety

Student text is rendered with MathJax with `\require` and auto-loading disabled, and everything else is HTML-escaped. The tutoring skill instructs the AI to treat student text strictly as data.

## Feedback

Feedback is not stored by JoTeX. The form opens a pre-filled issue on GitHub, which you review and submit with your own GitHub account; it is public and covered by GitHub's privacy policy. System info (app version, pad type, screen width, browser, recent errors) is included only if the box is ticked, and you can preview it. Pad content is never included.

## Your AI provider

When you use JoTeX through Claude or another assistant, that assistant sees tool results (including your LaTeX) under its own privacy policy.

## Deleting your data

Press **Delete pad** in the menu, or ask the AI to clear the feedback. Otherwise the 30-day expiry applies. To report a problem: open an issue on GitHub.
