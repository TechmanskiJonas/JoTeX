import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyKey } from '../web/editor/engine.js';
import { CASES } from './keystroke-cases.js';

const NAMED = new Set(['Backspace', 'Enter', 'Tab', 'ArrowRight', 'ArrowLeft']);
export function run(keys) {
  let st = { value: '', start: 0, end: 0 };
  for (const k of keys) for (const key of (NAMED.has(k) ? [k] : [...k])) st = applyKey(st, key);
  return st.value.slice(0, st.start) + '|' + st.value.slice(st.end);
}
for (const [name, keys, want] of CASES) test(name, () => assert.equal(run(keys), want));

import { inMath, mathWrap } from '../web/editor/engine.js';
test('inMath', () => {
  const at = (src) => { const i = src.indexOf('|'); return inMath(src.replace('|', ''), i); };
  assert.equal(at('a |b'), false);
  assert.equal(at('$x|$'), true);
  assert.equal(at('$x$ |'), false);
  assert.equal(at('$$ a | $$'), true);
  assert.equal(at('$$ a $$ |'), false);
  assert.equal(at('\\[ | \\]'), true);
  assert.equal(at('\\( a \\) |'), false);
  assert.equal(at('\\begin{align} x | \\end{align}'), true);
  assert.equal(at('\\begin{align} x \\end{align} |'), false);
  assert.equal(at('\\$ |'), false);
  assert.equal(at('% $ \n|'), false);
  assert.equal(at('$\\begin{cases} | '), true);
});
test('mathWrap', () => {
  assert.equal(mathWrap('', 0, '\\frac{#}{}'), '$\\frac{#}{}$');
  assert.equal(mathWrap('$$', 1, '\\frac{#}{}'), '\\frac{#}{}');
  assert.equal(mathWrap('', 0, '$#$'), '$#$');
  assert.equal(mathWrap('$x$', 3, '\\pi'), ' $\\pi$');
  assert.equal(mathWrap('', 0, '\\text{#}'), '\\text{#}');
  assert.equal(mathWrap('', 0, '\\begin{cases}\n  # \n\\end{cases}'), '\\[\n  \\begin{cases}\n    # \n  \\end{cases}\n\\]');
});
