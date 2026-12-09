import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanFeedback, sameToken, FB } from '../worker/feedback-core.js';

test('accepts a normal submission and normalises fields', () => {
  const f = cleanFeedback({ kind: 'bug', message: '  Tab does nothing  ', email: 'a@b.co', context: { app: '0.2.0' }, source: 'panel' });
  assert.equal(f.message, 'Tab does nothing'); assert.equal(f.kind, 'bug'); assert.equal(f.source, 'panel'); assert.match(f.context, /0\.2\.0/);
});
test('unknown kind becomes other; email optional', () => { const f = cleanFeedback({ kind: 'rant', message: 'hello' }); assert.equal(f.kind, 'other'); assert.equal(f.email, ''); });
test('rejects empty, too long, bad email, and honeypot', () => {
  assert.throws(() => cleanFeedback({ message: ' ' }), /few words/);
  assert.throws(() => cleanFeedback({ message: 'x'.repeat(FB.message + 1) }), /limited/);
  assert.throws(() => cleanFeedback({ message: 'hello', email: 'not-an-email' }), /email/);
  assert.throws(() => cleanFeedback({ message: 'hello', website: 'http://spam' }), /rejected/);
});
test('caps context and pad size', () => {
  const f = cleanFeedback({ message: 'hi there', context: { big: 'x'.repeat(10000) }, pad: 'y'.repeat(FB.pad + 50) });
  assert.ok(f.context.length <= FB.context); assert.equal(f.pad.length, FB.pad);
});
test('token comparison', () => {
  assert.equal(sameToken('abc', 'abc'), true); assert.equal(sameToken('abd', 'abc'), false); assert.equal(sameToken('ab', 'abc'), false);
  assert.equal(sameToken('', ''), false, 'empty secret never matches'); assert.equal(sameToken(undefined, 'abc'), false);
});
