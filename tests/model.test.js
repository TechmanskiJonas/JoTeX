import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, makePad, digest, LIMITS, newPadId } from '../worker/model.js';

const mem = () => { let pad = null; return { load: async () => pad && structuredClone(pad), save: async p => { pad = structuredClone(p); }, remove: async () => { pad = null; } }; };
const ws = async () => { const s = mem(); await run(s, 'create', { id: 'x', title: 'T', problems: [{ statement: 'a' }, { id: 'q', statement: 'b', points: '3', section: 'S' }] }); return s; };

test('ids are 128-bit hex and unique', () => { const a = newPadId(), b = newPadId(); assert.match(a, /^[0-9a-f]{32}$/); assert.notEqual(a, b); });
test('create assigns problem ids, scratch has one pad problem', async () => {
  const s = await ws(); const p = await run(s, 'get'); assert.deepEqual(p.problems.map(x => x.id), ['P1', 'q']); assert.equal(p.problems[1].points, 3);
  assert.equal(makePad({ id: 'y', type: 'scratch' }).problems[0].id, 'pad');
});
test('rejects bad input', async () => {
  await assert.rejects(run(mem(), 'create', { id: 'z', type: 'nope' }), /type must/);
  await assert.rejects(run(mem(), 'create', { id: 'z', problems: [{ id: 'a' }, { id: 'a' }] }), /duplicate/);
  await assert.rejects(run(mem(), 'create', { id: 'z', problems: [{ statement: 'x'.repeat(LIMITS.statement + 1) }] }), /longer than/);
});
test('save work bumps version only when changed; since returns unchanged', async () => {
  const s = await ws(); let r = await run(s, 'saveWork', { problem_id: 'q', text: '$x$' }); assert.equal(r.version, 2);
  r = await run(s, 'saveWork', { problem_id: 'q', text: '$x$' }); assert.equal(r.unchanged, true);
  assert.deepEqual(await run(s, 'get', { since: 2 }), { unchanged: true, version: 2 });
  await assert.rejects(run(s, 'saveWork', { problem_id: 'nope', text: '' }), /unknown problem_id/);
});
test('feedback add, validate, clear by id and all', async () => {
  const s = await ws();
  const r = await run(s, 'addFeedback', { items: [{ problem_id: 'q', anchor: 'x', severity: 'error', message: 'm $y$' }, { problem_id: 'P1', anchor: '', severity: 'ok', message: 'good' }] });
  assert.equal(r.ids.length, 2);
  await assert.rejects(run(s, 'addFeedback', { items: [{ problem_id: 'q', severity: 'loud', message: 'm' }] }), /severity/);
  await assert.rejects(run(s, 'addFeedback', { items: [{ problem_id: 'q', severity: 'note' }] }), /message is required/);
  assert.equal((await run(s, 'clearFeedback', { ids: [r.ids[0]] })).removed, 1);
  assert.equal((await run(s, 'clearFeedback', {})).removed, 1);
  assert.equal((await run(s, 'clearFeedback', {})).unchanged, true);
});
test('per-pad write rate limit', async () => {
  const s = await ws(); const t = 1_000_000;
  for (let i = 0; i < LIMITS.writesPerMinute; i++) await run(s, 'saveWork', { problem_id: 'q', text: 'v' + i }, t);
  await assert.rejects(run(s, 'saveWork', { problem_id: 'q', text: 'zz' }, t), /too many writes/);
  await run(s, 'saveWork', { problem_id: 'q', text: 'zz' }, t + 61000);
});
test('delete and missing pad', async () => {
  const s = await ws(); await run(s, 'delete'); await assert.rejects(run(s, 'get'), /not found/);
});
test('digest shows raw LaTeX and notes', async () => {
  const s = await ws(); await run(s, 'saveWork', { problem_id: 'q', text: '$x^2$' });
  await run(s, 'addFeedback', { items: [{ problem_id: 'q', anchor: 'x^2', severity: 'warn', message: 'check' }] });
  const d = digest(await run(s, 'get')); assert.match(d, /Student LaTeX:\n\$x\^2\$/); assert.match(d, /\[warn\] on "x\^2": check/);
});

test('seedWork fills empty boxes, refuses to overwrite without consent', async () => {
  const s = await ws();
  const r = await run(s, 'seedWork', { items: [{ problem_id: 'q', work: '$\\frac{}{}$' }] });
  assert.deepEqual(r.seeded, ['q']); assert.equal((await run(s, 'get')).problems.find(p => p.id === 'q').work, '$\\frac{}{}$');
  await run(s, 'saveWork', { problem_id: 'q', text: 'mine' });
  await assert.rejects(run(s, 'seedWork', { items: [{ problem_id: 'q', work: 'theirs' }] }), /already have student work/);
  await run(s, 'seedWork', { items: [{ problem_id: 'q', work: 'theirs' }], overwrite: true });
  assert.equal((await run(s, 'get')).problems.find(p => p.id === 'q').work, 'theirs');
  assert.equal((await run(s, 'seedWork', { items: [{ problem_id: 'q', work: 'theirs' }] })).unchanged, true);
  await assert.rejects(run(s, 'seedWork', { items: [{ problem_id: 'nope', work: 'x' }] }), /unknown problem_id/);
});
test('scratch pad can start with work', () => {
  assert.equal(makePad({ id: 'a', type: 'scratch', work: '$x$' }).problems[0].work, '$x$');
});
