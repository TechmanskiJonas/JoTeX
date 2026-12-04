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
