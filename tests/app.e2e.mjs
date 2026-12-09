// Drives the standalone app in Chromium at three widths, light and dark, checks behavior and writes screenshots.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('../web/', import.meta.url).pathname, out = process.env.SHOTS || '/tmp/jotex-shots';
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = createServer(async (q, r) => { try { let p = q.url.split('?')[0].split('#')[0]; if (p === '/') p = '/index.html'; r.setHeader('content-type', types[extname(p)] || 'text/plain'); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); } });
await new Promise(r => srv.listen(0, r));
const base = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch();
const errs = [];
const WORKSHEET = { title: 'Calculus warm-up', problems: [
  { id: '1a', section: 'Derivatives', points: 4, statement: 'Differentiate $f(x)=x^2\\sin x$.' },
  { id: '1b', section: 'Derivatives', points: 3, statement: 'Find $\\frac{d}{dx}e^{3x}$.' },
  { id: '2', section: 'Integrals', points: 5, statement: 'Compute $\\int_0^1 2x\\,dx$.' } ] };
const hash = '#/w/' + Buffer.from(JSON.stringify(WORKSHEET)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');

for (const [w, h, scheme] of [[1280, 800, 'light'], [800, 700, 'light'], [390, 780, 'dark'], [320, 640, 'light']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await pg.goto(base + hash); await pg.waitForSelector('.card'); await pg.waitForFunction(() => document.querySelector('.card .jx-prev') !== null);
  assert.equal(await pg.locator('.card').count(), 3, 'three problem cards');
  assert.match(await pg.locator('#title').inputValue(), /Calculus/);
  // type an answer with the real engine, check preview renders it
  const ed = pg.locator('.card').first().locator('textarea');
  await ed.click(); await pg.keyboard.type('$2x'); await pg.keyboard.press('Enter');
  if (w < 560) await pg.locator('#seg [data-v=split]').click();
  await pg.waitForFunction(() => document.querySelector('.card .pane.p svg'));
  // inject feedback the way the sync layer would, check underline/tag/note
  await pg.evaluate(() => { const { S } = window.__jotex; S.pad.feedback.push({ id: 'f_1', problem_id: '1a', anchor: '2x', severity: 'error', message: 'Where did $\\sin x$ go?', t: 1 }); document.querySelector('.card').dispatchEvent(new Event('x')); });
  await pg.evaluate(() => window.__jotex.S.cards.get('1a') && 0); // refresh through public path
  await pg.evaluate(() => { const { S } = window.__jotex; S.pad.version++; });
  // use the dismissed/refresh path: re-open the pad (feedback persisted by savePad)
  await pg.evaluate(() => { const { S, store, openPad } = window.__jotex; store.savePad(S.pad, { touch: false }); return openPad(S.pad.id); });
  await pg.waitForSelector('.note');
  assert.equal(await pg.locator('.jx-hl .fx.s-error').count() > 0, true, 'anchor underline in editor');
  assert.equal(await pg.locator('.pane.p .tg').count() > 0 || await pg.locator('.pane.p .fp').count() > 0, true, 'preview highlight');
  await pg.screenshot({ path: `${out}/${w}-${scheme}.png`, fullPage: false });
  // dismiss note
  await pg.locator('.note .x').click(); assert.equal(await pg.locator('.note').count(), 0);
  // horizontal overflow check
  const ov = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(ov <= 1, `no horizontal overflow at ${w}: ${ov}`);
  if (w >= 1000) assert.ok(await pg.locator('#rail').isVisible(), 'permanent rail on wide');
  else { assert.equal(await pg.locator('#rail').evaluate(e => e.getBoundingClientRect().right <= 1), true, 'rail hidden when narrow'); await pg.locator('#railOpen').click(); assert.ok(await pg.locator('#rail').isVisible()); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}/${w}-${scheme}-drawer.png` }); await pg.locator('#scrim').click({ position: { x: w - 10, y: 200 } }); }
  // library: new scratchpad, history lists both, switcher
  await pg.evaluate(() => window.__jotex.create('scratch')); await pg.waitForSelector('.t-scratch');
  await pg.keyboard.press('Control+k'); await pg.waitForSelector('#switcher[open]'); assert.ok(await pg.locator('#swl [data-i]').count() >= 2); await pg.keyboard.press('Escape');
  await ctx.close();
}
// dark by default; block menu; reference; Ctrl+S; feedback opens GitHub
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' }), pg = await ctx.newPage();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const opened = []; await pg.exposeFunction('__opened', u => opened.push(u)); await pg.addInitScript(() => { window.open = u => { window.__opened(u); return null; }; });
  await pg.goto(base + '#/new/scratch'); await pg.waitForSelector('.t-scratch'); await pg.waitForFunction(() => window.__jotex.S.texBase);
  const bg = await pg.evaluate(() => getComputedStyle(document.body).backgroundColor); assert.notEqual(bg, 'rgb(255, 255, 255)', 'dark even when the OS is light: ' + bg);
  await pg.locator('.t-scratch textarea').click(); await pg.keyboard.type('$x^2');
  // code block menu
  await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=copy]').click();
  assert.equal(await pg.evaluate(() => navigator.clipboard.readText()), '$x^2$');
  await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=clear]').click(); assert.equal(await pg.locator('.t-scratch textarea').inputValue(), '');
  await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=undo]').click(); assert.equal(await pg.locator('.t-scratch textarea').inputValue(), '$x^2$');
  await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=nums]').click(); assert.equal(await pg.locator('.jx-ed.nums').count(), 0, 'line numbers off');
  await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=nums]').click(); assert.equal(await pg.locator('.jx-ed.nums').count(), 1, 'line numbers on');
  const dl = pg.waitForEvent('download'); await pg.locator('[data-blkbtn]').click(); await pg.locator('[data-b=download]').click(); assert.match((await dl).suggestedFilename(), /\.tex$/);
  // reference: search, insert at caret
  await pg.locator('.t-scratch textarea').click(); await pg.keyboard.press('End');
  await pg.locator('#refBtn').click(); await pg.waitForSelector('#ref[open] .refi svg');
  await pg.locator('#refq').fill('fraction'); await pg.locator('.refi').first().click();
  assert.equal(await pg.locator('.t-scratch textarea').inputValue(), '$x^2$ $\\frac{}{}$', 'snippet inserted, wrapped in math');
  { const d = await pg.evaluate(() => { const b = document.querySelector('#refClose').getBoundingClientRect(), s = document.querySelector('#refClose svg').getBoundingClientRect(); return [Math.abs((b.left + b.width / 2) - (s.left + s.width / 2)), Math.abs((b.top + b.height / 2) - (s.top + s.height / 2))]; }); assert.ok(d[0] < 1.5 && d[1] < 1.5, 'reference close icon centered: ' + d); }
  await pg.screenshot({ path: `${out}/reference-1280.png` });
  await pg.locator('#refClose').click();
  // Ctrl+S
  await pg.locator('.t-scratch textarea').click(); await pg.keyboard.press('Control+s'); assert.equal(await pg.locator('#status').innerText(), 'Saved');
  // text size: A+ keeps the menu open and enlarges the editor and preview
  { const fs = () => pg.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.jx-ed textarea')).fontSize));
    const before = await fs(); await pg.locator('#moreBtn').click(); await pg.locator('[data-sz="1"]').click(); await pg.locator('[data-sz="1"]').click();
    assert.equal(await pg.locator('#moreMenu').isVisible(), true, 'menu stays open'); assert.equal(await fs(), before + 2, 'text size +2');
    await pg.locator('[data-sz="-1"]').click(); await pg.locator('[data-sz="-1"]').click(); await pg.keyboard.press('Escape'); assert.equal(await fs(), before); }
  // theme toggle
  await pg.locator('#moreBtn').click(); await pg.locator('[data-act=theme]').click();
  assert.equal(await pg.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)', 'light after toggle');
  // feedback -> GitHub issue
  await pg.locator('#moreBtn').click(); await pg.locator('[data-act=feedback]').click(); await pg.waitForSelector('#feedback[open]');
  await pg.locator('#fbSend').click(); assert.match(await pg.locator('#fbStatus').innerText(), /few words/);
  await pg.locator('label:has(input[value=idea])').click(); await pg.locator('#fbMsg').fill('Symbol palette please');
  await pg.locator('#fbSend').click(); await pg.waitForFunction(() => !document.querySelector('#feedback').open);
  assert.equal(opened.length, 1); assert.match(opened[0], /github\.com\/TechmanskiJonas\/JoTeX\/issues\/new\?title=%5Bidea%5D%20Symbol%20palette%20please/); assert.match(opened[0], /labels=enhancement/);
  await ctx.close();
}
// fallback link: percent-encoded JSON worksheet, opened twice must not duplicate
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 700 } }), pg = await ctx.newPage();
  const url = base + '#/j/' + encodeURIComponent(JSON.stringify({ title: 'Fallback', problems: [{ id: '1', statement: 'Solve $x+1=3$.' }, { id: '2', statement: 'Factor $x^2-1$.' }] }));
  await pg.goto(url); await pg.waitForSelector('.card'); assert.equal(await pg.locator('.card').count(), 2);
  await pg.reload(); await pg.waitForSelector('.card'); assert.equal(await pg.locator('#list .row').count(), 1, 'no duplicate pad on reload');
  await pg.locator('.card textarea').first().click(); await pg.keyboard.type('x=2');
  await pg.locator('#moreBtn').click(); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await pg.locator('[data-act=copywork]').click(); await pg.waitForTimeout(200);
  const txt = await pg.evaluate(() => navigator.clipboard.readText()); assert.match(txt, /Student LaTeX:\nx=2/); assert.match(txt, /## 2/);
  await ctx.close();
}
assert.deepEqual(errs, [], 'console/page errors: ' + errs.join(' | '));
await b.close(); srv.close(); console.log('app e2e ok; screenshots in', out);
