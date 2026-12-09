// Fake MCP Apps host: loads the real UI resource from the running Worker into a sandboxed iframe,
// answers the postMessage protocol, proxies tools/call to /mcp, and checks the whole AI <-> student loop.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://127.0.0.1:8792';
const rpc = async (method, params, id = 1) => (await (await fetch(BASE + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })).json()).result;
const tool = (name, args) => rpc('tools/call', { name, arguments: args });

const created = await tool('create_worksheet', { title: 'Panel test', problems: [{ id: '1', statement: 'Compute $1+1$.', section: 'A' }, { id: '2', statement: 'Compute $2\\cdot 3$.', section: 'A' }] });
const padId = created.structuredContent.padId;
const res = (await rpc('resources/read', { uri: 'ui://jotex/pad.html' })).contents[0];
assert.equal(res.mimeType, 'text/html;profile=mcp-app');

const page = `<!doctype html><body style="margin:0"><iframe id="v" sandbox="allow-scripts" style="width:100vw;height:100vh;border:0"></iframe><script>
window.log = []; const f = document.getElementById('v'); window.mode = 'fullscreen';
const ctx = () => ({ theme: 'dark', displayMode: window.mode, availableDisplayModes: ['inline','fullscreen'], styles: { variables: { '--color-background-primary': '#141413', '--color-text-primary': '#f0eee6', '--color-background-secondary': '#1f1e1d', '--color-border-tertiary': '#3a3935', '--font-sans': 'Georgia, serif' } }, containerDimensions: { width: 700, maxHeight: 900 } });
const reply = (id, result) => f.contentWindow.postMessage({ jsonrpc: '2.0', id, result }, '*');
window.addEventListener('message', async e => {
  if (e.source !== f.contentWindow) return; const m = e.data; if (!m || m.jsonrpc !== '2.0') return; window.log.push(m);
  if (m.method === 'ui/initialize') reply(m.id, { protocolVersion: '2026-01-26', hostInfo: { name: 'fake', version: '0' }, hostCapabilities: {}, hostContext: ctx() });
  else if (m.method === 'ui/notifications/initialized') f.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: window.TOOL_RESULT }, '*');
  else if (m.method === 'tools/call') { const r = await fetch('${BASE}/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: m.params }) }).then(r => r.json()); reply(m.id, r.result); }
  else if (m.method === 'ui/message') { if (!Array.isArray(m.params.content)) f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'content must be an array' } }, '*'); else reply(m.id, {}); }
  else if (m.method === 'ui/update-model-context' || m.method === 'ui/open-link') reply(m.id, {});
  else if (m.method === 'ui/request-display-mode') { window.mode = m.params.mode; reply(m.id, { mode: m.params.mode }); f.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { displayMode: window.mode } }, '*'); }
});
window.load = (html) => { f.srcdoc = html; };
</script></body>`;
const srv = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page); });
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 720, height: 800 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://localhost:${srv.address().port}/`);
await pg.evaluate(([html, tr]) => { window.TOOL_RESULT = tr; window.load(html); }, [res.text, { content: created.content, structuredContent: created.structuredContent }]);
const fr = pg.frameLocator('#v');
await fr.locator('.card').first().waitFor({ timeout: 20000 });
assert.equal(await fr.locator('.card').count(), 2, 'cards from tool result');
assert.match(await fr.locator('#title').inputValue(), /Panel test/);
await fr.locator('#check').waitFor();
// host theme variables applied
assert.equal(await fr.locator('body').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(20, 20, 19)', 'host background variable');
// student types; work reaches the server through jotex_save_work
await fr.locator('.card').first().locator('textarea').click(); await pg.keyboard.type('$1+1=2');
await fr.locator('#status').filter({ hasText: /^Saved$/ }).waitFor({ timeout: 10000 });
let gw = await tool('get_work', { worksheet_id: padId }); assert.match(gw.content[0].text, /\$1\+1=2\$/, 'AI can read the student LaTeX');
// AI adds feedback; it appears in the panel without any chat turn
await tool('add_feedback', { worksheet_id: padId, items: [{ problem_id: '1', anchor: '1+1=2', severity: 'ok', message: 'Correct: $1+1=2$.' }] });
await fr.locator('.note').first().waitFor({ timeout: 15000 });
assert.ok(await fr.locator('.jx-hl .fx.s-ok').count() > 0, 'underline from AI note');
// Check my work -> ui/message with the worksheet id
await fr.locator('#check').click();
await pg.waitForFunction(() => window.log.some(m => m.method === 'ui/message'));
await fr.locator('#status', { hasText: /^Sent$/ }).waitFor({ timeout: 5000 });
const msg = await pg.evaluate(() => window.log.find(m => m.method === 'ui/message').params.content[0].text); assert.ok(msg.includes(padId), 'message names the worksheet');
assert.ok(await pg.evaluate(() => window.log.some(m => m.method === 'ui/update-model-context')), 'model context updated');
await pg.screenshot({ path: (process.env.SHOTS || '/tmp/jotex-shots') + '/host-panel.png' });
// feedback opens a pre-filled GitHub issue through the host
await fr.locator('#moreBtn').click(); await fr.locator('[data-act=feedback]').click();
await fr.locator('#feedback[open]').waitFor();
await fr.locator('#fbMsg').fill('Panel feedback from the host test'); await fr.locator('#fbSend').click();
await pg.waitForFunction(() => window.log.some(m => m.method === 'ui/open-link'));
const lnk = await pg.evaluate(() => window.log.find(m => m.method === 'ui/open-link').params.url);
assert.match(lnk, /github\.com\/TechmanskiJonas\/JoTeX\/issues\/new/); assert.match(decodeURIComponent(lnk), /Panel feedback from the host test/); assert.match(decodeURIComponent(lnk), /"mode": "panel"/);
// macros dialog also works without form submission (sandbox has no allow-forms)
await fr.locator('#moreBtn').click(); await fr.locator('[data-act=macros]').click();
await fr.locator('#macroText').fill('\\newcommand{\\R}{\\mathbb{R}}'); await fr.locator('#macroSave').click();
await pg.waitForFunction(() => window.log.some(m => m.params?.name === 'jotex_set_meta' && m.params.arguments.macros?.includes('mathbb')));
// inline mode shows a compact card and reports its size
await pg.evaluate(() => { window.mode = 'inline'; document.getElementById('v').contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { displayMode: 'inline' } }, '*'); });
await fr.locator('.compactcard').waitFor();
await pg.waitForFunction(() => window.log.some(m => m.method === 'ui/notifications/size-changed'));
{ const h = await pg.evaluate(() => window.log.filter(m => m.method === 'ui/notifications/size-changed').pop().params.height); assert.ok(h > 40 && h < 100, 'inline height fits the card: ' + h); }
await fr.locator('.compactcard').screenshot({ path: (process.env.SHOTS || '/tmp/jotex-shots') + '/inline.png' });
await fr.locator('#openPanel').click(); await fr.locator('.card').first().waitFor();
assert.deepEqual(errs, [], 'page errors');
await b.close(); srv.close(); console.log('host e2e ok');
