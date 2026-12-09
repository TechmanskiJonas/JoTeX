import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const j = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
test('marketplace points at an existing plugin', () => {
  const m = j('.claude-plugin/marketplace.json'); assert.ok(m.name && m.owner.name);
  for (const p of m.plugins) { assert.ok(existsSync(new URL('../' + p.source + '/.claude-plugin/plugin.json', import.meta.url)), p.name); assert.equal(j(p.source + '/.claude-plugin/plugin.json').name, p.name); }
});
test('plugin MCP config targets the /mcp endpoint', () => {
  const c = j('plugin/.mcp.json').mcpServers.jotex; assert.equal(c.type, 'http'); assert.match(c.url, /^https:\/\/.+\/mcp$/);
});
test('skill frontmatter is valid for claude.ai upload', () => {
  const t = readFileSync(new URL('../plugin/skills/jotex-tutor/SKILL.md', import.meta.url), 'utf8');
  const fm = t.match(/^---\n([\s\S]*?)\n---/)[1];
  const name = fm.match(/^name: (.+)$/m)[1], desc = fm.match(/^description: (.+)$/m)[1];
  assert.equal(name, 'jotex-tutor'); assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/); assert.ok(name.length <= 64);
  assert.ok(desc.length <= 200, 'description must be 200 characters or fewer for claude.ai: ' + desc.length);
});
test('every tool the skill names exists on the server', async () => {
  const { TOOLS } = await import('../worker/mcp.js');
  const names = new Set(TOOLS.map(t => t.name)), skill = readFileSync(new URL('../plugin/skills/jotex-tutor/SKILL.md', import.meta.url), 'utf8');
  for (const n of ['open_scratchpad', 'create_worksheet', 'get_work', 'add_feedback', 'clear_feedback', 'add_problems']) { assert.ok(names.has(n), n); assert.ok(skill.includes('`' + n + '`'), n + ' in skill'); }
  for (const t of TOOLS.filter(t => t.name.startsWith('jotex_'))) assert.deepEqual(t._meta.ui.visibility, ['app'], t.name + ' hidden from the model');
});
test('registry server.json is valid and matches the plugin and server', async () => {
  const s = j('server.json'), { VERSION } = await import('../worker/mcp.js');
  assert.match(s.name, /^io\.github\.TechmanskiJonas\/[a-z0-9-]+$/);
  assert.ok(s.description.length <= 100, 'registry description must be 100 characters or fewer');
  assert.equal(s.version, VERSION, 'server.json version matches the MCP server');
  assert.equal(j('plugin/.claude-plugin/plugin.json').version, VERSION, 'plugin version matches the MCP server');
  assert.equal(s.remotes[0].type, 'streamable-http');
  assert.equal(s.remotes[0].url, j('plugin/.mcp.json').mcpServers.jotex.url);
});
test('every tool has a title and safety annotations (directory requirement)', async () => {
  const { TOOLS } = await import('../worker/mcp.js');
  for (const t of TOOLS) {
    assert.ok(t.title, t.name + ' title'); assert.ok(t.name.length <= 64, t.name);
    assert.equal(typeof t.annotations?.readOnlyHint, 'boolean', t.name + ' readOnlyHint');
    if (!t.annotations.readOnlyHint) assert.equal(typeof t.annotations.destructiveHint, 'boolean', t.name + ' destructiveHint');
  }
});
test('plugin folder has the files the plugin directory requires', () => {
  for (const f of ['README.md', 'LICENSE']) assert.ok(existsSync(new URL('../plugin/' + f, import.meta.url)), 'plugin/' + f);
  const words = readFileSync(new URL('../plugin/README.md', import.meta.url), 'utf8').replace(/```[\s\S]*?```/g, '').split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 40, 'plugin README needs 40+ words outside code blocks: ' + words);
});
