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
// feedback dialog without a server: validation, error with GitHub fallback, draft kept
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 } }), pg = await ctx.newPage();
  await pg.goto(base + '#/new/scratch'); await pg.waitForSelector('.t-scratch');
  await pg.locator('#moreBtn').click(); await pg.locator('[data-act=feedback]').click(); await pg.waitForSelector('#feedback[open]');
  await pg.locator('#fbSend').click(); assert.match(await pg.locator('#fbStatus').innerText(), /few words/);
  await pg.locator('label:has(input[value=idea])').click(); assert.equal(await pg.locator('#fbMsgLabel').innerText(), 'What would make JoTeX better?');
  await pg.locator('#fbMsg').fill('Add a symbol palette please');
  await pg.locator('#fbEmail').fill('bad'); await pg.locator('#fbSend').click(); assert.match(await pg.locator('#fbStatus').innerText(), /email/);
  await pg.locator('#fbEmail').fill('');
  await pg.locator('#fbSend').click(); await pg.waitForSelector('#fbIssue:not([hidden])');
  assert.match(await pg.locator('#fbStatus').innerText(), /Could not send/);
  await pg.screenshot({ path: `${out}/feedback-390.png` });
  await pg.locator('#fbCancel').click(); await pg.locator('#railOpen').click(); await pg.locator('#railFeedback').click();
  assert.equal(await pg.locator('#fbMsg').inputValue(), 'Add a symbol palette please', 'draft kept');
  assert.ok(await pg.locator('input[value=idea]').isChecked());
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
