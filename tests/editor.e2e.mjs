// Browser test: drives the real editor with real key events and checks alignment, undo and keystroke cases.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { CASES } from './keystroke-cases.js';

const root = new URL('../web/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = createServer(async (q, r) => { try { let p = q.url.split('?')[0]; if (p === '/') p = '/test.html'; r.setHeader('content-type', types[extname(p)] || 'text/plain'); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); } });
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch(); const pg = await b.newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://localhost:${srv.address().port}/`);
const NAMED = new Set(['Backspace', 'Enter', 'Tab', 'ArrowRight', 'ArrowLeft']);
let fails = 0;
for (const [name, keys, want] of CASES) {
  await pg.evaluate(() => { window.ed.value = ''; window.ed.focus(); });
  for (const k of keys) { if (NAMED.has(k)) await pg.keyboard.press(k); else for (const ch of k) await pg.keyboard.press(ch === '\\' ? 'Backslash' : ch === '|' ? 'Shift+Backslash' : ch === ' ' ? 'Space' : ch); }
  const got = await pg.evaluate(() => { const t = window.ed.el; return t.value.slice(0, t.selectionStart) + '|' + t.value.slice(t.selectionEnd); });
  if (got !== want) { fails++; console.log('FAIL', name, JSON.stringify(got), 'want', JSON.stringify(want)); }
}
// undo/redo
await pg.evaluate(() => { window.ed.value = ''; window.ed.focus(); });
await pg.keyboard.type('hello'); await pg.keyboard.press('Enter'); await pg.keyboard.type('x');
await pg.keyboard.press('Control+z'); await pg.keyboard.press('Control+z');
assert.equal(await pg.evaluate(() => window.ed.value), 'hello', 'undo');
await pg.keyboard.press('Control+Shift+z');
assert.equal(await pg.evaluate(() => window.ed.value), 'hello\n', 'redo');
// pixel alignment while wrapping: highlight layer and textarea must have equal height and line wrap
await pg.evaluate(() => { window.ed.value = 'a'.repeat(30) + ' ' + 'word '.repeat(80) + '\\alpha $x$'; });
const m = await pg.evaluate(() => { const h = document.querySelector('.jx-hl').getBoundingClientRect(), t = window.ed.el.getBoundingClientRect(); return { dh: Math.abs(h.height - t.height), sb: window.ed.el.scrollHeight - window.ed.el.clientHeight }; });
assert.ok(m.dh <= 2 && m.sb <= 2, 'alignment ' + JSON.stringify(m));
// line numbers: one block per source line, caret line marked, wrapped lines keep their number
await pg.evaluate(() => { window.ed.value = 'a\n' + 'long '.repeat(60) + '\n\nlast'; window.ed.el.focus(); window.ed.select(3); });
assert.equal(await pg.locator('.jx-hl .l').count(), 4, 'four lines');
assert.equal(await pg.locator('.jx-hl .l').nth(1).evaluate(e => e.classList.contains('cur')), true, 'caret line highlighted');
const wrapOk = await pg.evaluate(() => { const ta = window.ed.el, h = document.querySelector('.jx-hl'); return Math.abs(h.scrollHeight - ta.scrollHeight) <= 3; });
assert.ok(wrapOk, 'wrapped line heights match the textarea');
// caret x position matches: the mirror and the textarea share padding (line-number gutter)
const padOk = await pg.evaluate(() => getComputedStyle(window.ed.el).paddingLeft === getComputedStyle(document.querySelector('.jx-hl')).paddingLeft);
assert.ok(padOk, 'gutter padding identical');
// soft-keyboard path: insertText fires beforeinput/input without keydown
await pg.evaluate(() => { window.ed.value = ''; window.ed.focus(); });
for (const ch of '$\\frac') await pg.keyboard.insertText(ch);
await pg.keyboard.insertText('1');
assert.equal(await pg.evaluate(() => window.ed.value), '$\\frac{1}{}$', 'beforeinput engine');
// renderer with real MathJax
await pg.waitForFunction(() => window.ready);
let r = await pg.evaluate(() => window.R('Find $\\frac{1}{2}$ and \\[x^2\\] ok'));
assert.equal(r.errs.length, 0); assert.equal(await pg.locator('#p svg').count(), 2, 'two svgs');
r = await pg.evaluate(() => window.R('bad $\\notacommand{x}$ here'));
assert.equal(r.errs.length, 1, 'undefined command is an error: ' + JSON.stringify(r.errs));
r = await pg.evaluate(() => window.R('half $\\frac{1}{$ done'));
assert.equal(r.errs.length, 1, 'bad math reported, page still alive');
r = await pg.evaluate(() => window.R('so $x^2$ yes', [{ s: 3, e: 8, sev: 'error', n: 1 }]));
assert.equal(await pg.locator('#p .fp.s-error').count(), 1); assert.equal(await pg.locator('#p sup.tg').innerText(), '1');
assert.equal(await pg.locator('script[src*="cdn"]').count(), 0);
// autocomplete popup
await pg.goto(pg.url().split('?')[0] + '?ac'); await pg.waitForFunction(() => window.ready && window.ac);
await pg.evaluate(() => { window.ed.value = ''; window.ed.focus(); });
await pg.keyboard.type('\\alp');
await pg.locator('.jx-ac-i').first().waitFor();
assert.match(await pg.locator('.jx-ac-i').first().innerText(), /alpha/); assert.ok(await pg.locator('.jx-ac-i svg').count() >= 1, 'rendered glyph');
await pg.keyboard.press('Enter');
assert.equal(await pg.evaluate(() => window.ed.value), '\\alpha', 'accepted');
await pg.evaluate(() => { window.ed.value = ''; window.ed.focus(); });
await pg.keyboard.type('\\fra'); await pg.keyboard.press('Tab');
assert.equal(await pg.evaluate(() => { const t = window.ed.el; return t.value.slice(0, t.selectionStart) + '|' + t.value.slice(t.selectionEnd); }), '\\frac{|}{}', 'frac snippet');
assert.equal(await pg.locator('.jx-ac').isHidden(), true);
await pg.keyboard.type('\\zzzz'); assert.equal(await pg.locator('.jx-ac').isHidden(), true, 'no matches hides popup');
assert.deepEqual(errs, [], 'page errors');
await b.close(); srv.close();
if (fails) { console.log(fails, 'case(s) failed'); process.exit(1); }
console.log('e2e ok:', CASES.length, 'cases + undo + alignment + MathJax render');
