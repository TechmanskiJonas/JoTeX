// Renders listing screenshots (web/shots/*.png, 1800px wide) and the icon PNGs from web/icon.svg.
// Usage: node scripts/make-shots.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = new URL('../web/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = createServer(async (q, r) => { try { let p = q.url.split('?')[0].split('#')[0]; if (p === '/') p = '/index.html'; r.setHeader('content-type', types[extname(p)] || 'text/plain'); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); } });
await new Promise(r => srv.listen(0, r));
const base = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch();

// Icons
for (const size of [512, 1024]) {
  const pg = await b.newPage({ viewport: { width: size, height: size } });
  await pg.setContent(`<html><body style="margin:0;background:transparent">${(await readFile(join(root, 'icon.svg'), 'utf8')).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  await pg.screenshot({ path: join(root, `icon-${size}.png`), omitBackground: true });
  await pg.close();
}

const WS = {
  title: 'Derivatives practice',
  problems: [
    { id: '1', section: 'Product rule', statement: 'Differentiate $f(x)=x^2\\sin x$.' },
    { id: '2', section: 'Chain rule', statement: 'Find $\\dfrac{d}{dx}\\,e^{3x^2}$.' },
    { id: '3', section: 'Chain rule', statement: 'Differentiate $g(x)=\\sqrt{1+\\cos x}$.' },
  ],
};
const WORK = {
  '1': "$f'(x) = 2x\\sin x + x^2\\sin x$",
  '2': "$\\frac{d}{dx}e^{3x^2} = e^{3x^2}\\cdot 6x$",
  '3': '',
};
const NOTES = [
  { id: 'f_1', problem_id: '1', anchor: 'x^2\\sin x', severity: 'error', message: 'Check the second term: what is $\\frac{d}{dx}\\sin x$?', t: 1 },
  { id: 'f_2', problem_id: '1', anchor: '2x\\sin x', severity: 'ok', message: 'Right: $(x^2)\'=2x$ times $\\sin x$.', t: 2 },
  { id: 'f_3', problem_id: '2', anchor: '', severity: 'ok', message: 'Correct. You could also write it as $6x\\,e^{3x^2}$.', t: 3 },
];
const SCRATCH = `Integration by parts with $u=x$, $dv=e^{x}\\,dx$:
\\[
\\begin{aligned}
\\int x e^{x}\\,dx &= x e^{x} - \\int e^{x}\\,dx \\\\
&= x e^{x} - e^{x} + C \\\\
&= (x-1)e^{x} + C
\\end{aligned}
\\]
Check: $\\frac{d}{dx}\\big[(x-1)e^{x}\\big] = e^{x} + (x-1)e^{x} = x e^{x}$.`;

async function page(theme, width, height) {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1800 / width });
  await ctx.addInitScript(t => localStorage.setItem('jotex:pref:theme', t), theme);
  return ctx.newPage();
}
async function settle(pg) {
  await pg.waitForFunction(() => document.querySelector('.jx-prev mjx-container, .jx-prev svg'), null, { timeout: 15000 }).catch(() => {});
  await pg.waitForTimeout(1200);
}
async function worksheet(theme, width, height, file, after) {
  const pg = await page(theme, width, height);
  await pg.goto(base + '#/j/' + encodeURIComponent(JSON.stringify(WS)));
  await pg.waitForFunction(() => window.__jotex?.S?.pad);
  await pg.evaluate(({ WORK, NOTES }) => { const { S, store, openPad } = window.__jotex; for (const p of S.pad.problems) p.work = WORK[p.id] ?? ''; S.pad.feedback = NOTES; store.savePad(S.pad, { touch: false }); return openPad(S.pad.id); }, { WORK, NOTES });
  await settle(pg);
  if (after) await after(pg);
  await pg.mouse.move(0, height - 1);
  await pg.screenshot({ path: join(root, 'shots', file) });
  await pg.context().close();
}

await worksheet('dark', 1200, 760, '1-worksheet.png');
await worksheet('light', 1200, 760, '4-feedback-light.png', async pg => { await pg.locator('.note .num').first().click(); await pg.waitForTimeout(500); });

{ // scratchpad, light
  const pg = await page('light', 1200, 760);
  await pg.goto(base);
  await pg.waitForFunction(() => window.__jotex?.S);
  await pg.evaluate(SCRATCH => { const { store, openPad } = window.__jotex; for (const p of store.listPads()) store.deletePad(p.id); const pad = store.newPad('scratch'); pad.title = 'Integration by parts'; pad.problems[0].work = SCRATCH; store.savePad(pad); location.hash = '#/p/' + pad.id; return openPad(pad.id); }, SCRATCH);
  await settle(pg);
  await pg.screenshot({ path: join(root, 'shots', '2-scratchpad.png') });
  await pg.context().close();
}

await worksheet('dark', 1200, 760, '3-reference.png', async pg => { await pg.click('#refBtn'); await pg.fill('#refq', 'frac'); await pg.waitForTimeout(900); });

await b.close(); srv.close();
console.log('shots ok');
