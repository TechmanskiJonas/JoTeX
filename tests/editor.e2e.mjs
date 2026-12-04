// Browser test: drives the real editor with real key events and checks alignment, undo and keystroke cases.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { CASES } from './keystroke-cases.js';

const root = new URL('../web/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = createServer(async (q, r) => { try { const p = q.url === '/' ? '/test.html' : q.url.split('?')[0]; r.setHeader('content-type', types[extname(p)] || 'text/plain'); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); } });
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
assert.deepEqual(errs, [], 'page errors');
await b.close(); srv.close();
if (fails) { console.log(fails, 'case(s) failed'); process.exit(1); }
console.log('editor e2e ok:', CASES.length, 'cases + undo + alignment');
