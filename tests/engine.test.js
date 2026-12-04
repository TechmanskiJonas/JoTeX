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
