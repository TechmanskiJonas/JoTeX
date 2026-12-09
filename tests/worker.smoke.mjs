// Starts `wrangler dev` locally and exercises the REST API and the MCP endpoint end to end.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const port = 8799 + Math.floor(Math.random() * 100);
const EXT = process.env.BASE; // use an already running dev server
const proc = EXT ? { kill() {}, stdout: { on() {} }, stderr: { on() {} } } : spawn('npx', ['wrangler', 'dev', '--port', String(port), '--local', '--log-level', 'warn'], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; proc.stdout.on('data', d => log += d); proc.stderr.on('data', d => log += d);
const base = EXT || `http://127.0.0.1:${port}`;
const stop = () => proc.kill('SIGTERM');
process.on('exit', stop);
try {
  for (let i = 0; i < 240; i++) { try { if ((await fetch(base + '/embed')).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); if (i === 239) throw new Error('wrangler did not start\n' + log); }
  for (const path of ['/index.html', '/embed.html', '/app/main.js', '/vendor/tex-svg.js', '/about', '/privacy', '/icon.svg', '/icon-512.png', '/shots/1-worksheet.png']) assert.equal((await fetch(base + path)).status, 200, path);
  { const r = await fetch(base + '/.well-known/mcp/server-card.json'); assert.equal(r.status, 200, 'server card');
    const c = await r.json(); assert.equal(c.serverInfo.name, 'jotex'); assert.equal(c.authentication.required, false);
    assert.ok(c.tools.some(t => t.name === 'create_worksheet') && !c.tools.some(t => t.name.startsWith('jotex_')), 'server card lists model tools only'); }
  assert.equal((await fetch(base + '/.well-known/openai-apps-challenge')).status, 404, 'no challenge until the variable is set');
  const root = await fetch(base + '/'); assert.equal(root.status, 200, 'GET / serves the app'); assert.match(await root.text(), /<title>JoTeX/);
  const rpc = async (method, params, id = 1) => (await (await fetch(base + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })).json());
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.result.serverInfo.name, 'jotex');
  const tools = (await rpc('tools/list')).result.tools.map(t => t.name);
  for (const n of ['open_scratchpad', 'create_worksheet', 'get_work', 'add_feedback', 'clear_feedback']) assert.ok(tools.includes(n), n);
  const cw = (await rpc('tools/call', { name: 'create_worksheet', arguments: { title: 'Calc', problems: [{ statement: 'Differentiate $x^2$' }, { id: '2', statement: 'Integrate $2x$' }] } })).result;
  const id = cw.structuredContent.padId; assert.match(id, /^[0-9a-f]{32}$/);
  // student saves work through the REST API (as the web app does)
  let r = await fetch(`${base}/api/pads/${id}/work/P1`, { method: 'PUT', body: JSON.stringify({ text: '$2x+1$' }) }); assert.equal(r.status, 200);
  const gw = (await rpc('tools/call', { name: 'get_work', arguments: { worksheet_id: id } })).result;
  assert.match(gw.content[0].text, /\$2x\+1\$/);
  const sw = (await rpc('tools/call', { name: 'seed_work', arguments: { worksheet_id: id, items: [{ problem_id: '2', work: '$\\int$' }] } })).result;
  assert.ok(!sw.isError && sw.structuredContent.seeded[0] === '2', 'seed_work: ' + JSON.stringify(sw));
  const sw2 = (await rpc('tools/call', { name: 'seed_work', arguments: { worksheet_id: id, items: [{ problem_id: '2', work: 'other' }] } })).result;
  assert.ok(sw2.isError, 'seed_work refuses overwrite');
  const af = (await rpc('tools/call', { name: 'add_feedback', arguments: { worksheet_id: id, items: [{ problem_id: 'P1', anchor: '+1', severity: 'error', message: 'Where does $+1$ come from?' }] } })).result;
  assert.ok(!af.isError, JSON.stringify(af));
  const pad = await (await fetch(`${base}/api/pads/${id}`)).json(); assert.equal(pad.feedback.length, 1); assert.equal(pad.feedback[0].anchor, '+1');
  const bad = (await rpc('tools/call', { name: 'get_work', arguments: { worksheet_id: 'nope' } })).result; assert.equal(bad.isError, true);
  const res = (await rpc('resources/read', { uri: 'ui://jotex/pad.html' })).result.contents[0];
  assert.equal(res.mimeType, 'text/html;profile=mcp-app'); assert.ok(res.text.includes(base), 'origin substituted');
  assert.equal((await fetch(`${base}/api/pads/${id}/feedback`, { method: 'DELETE', body: '{}' })).status, 200);
  assert.equal((await fetch(`${base}/api/pads/${'0'.repeat(32)}`)).status, 404);
  assert.equal((await fetch(base + '/mcp')).status, 405);
  const fl = (await rpc('tools/call', { name: 'feedback_link', arguments: { kind: 'bug', summary: 'Tab broke', details: 'In dfrac' } })).result;
  assert.match(fl.structuredContent.url, /^https:\/\/github\.com\/TechmanskiJonas\/JoTeX\/issues\/new\?title=%5Bbug%5D%20Tab%20broke/);
  console.log('worker smoke ok');
} catch (e) { console.error(e, '\n--- wrangler log ---\n' + log); process.exitCode = 1; } finally { stop(); }
