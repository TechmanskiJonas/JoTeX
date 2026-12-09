import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, anchorsFor } from '../web/render/render.js';

const tex = (s, d, errs) => { if (s.includes('BAD')) { errs.push('bad'); return '<b class="bad"></b>'; } return `<m${d ? ' d' : ''}>${s}</m>`; };
const R = (src, o = {}) => { const errs = []; return { html: render(src, { tex, errs, ...o }), errs }; };

test('inline and display math', () => {
  assert.match(R('a $x$ b').html, /a <span class="mj" data-s="2" data-e="5"><m>x<\/m><\/span> b/);
  assert.match(R('$$y$$').html, /<m d>y<\/m>/);
  assert.match(R('\\[z\\]').html, /<m d>z<\/m>/);
  assert.match(R('\\(w\\)').html, /<m>w<\/m>/);
});
test('line breaks and comments', () => {
  assert.equal(R('a\\\\b').html, 'a<br>b');
  assert.equal(R('a \\newline b').html, 'a <br> b');
  assert.ok(!R('a % hidden $x$\nb').html.includes('<m>'));
});
test('escaped dollar is text', () => assert.match(R('cost \\$5').html, /cost \$5/));
test('top-level environment', () => assert.match(R('\\begin{aligned}a&=b\\end{aligned}').html, /<m d>\\begin\{aligned\}/));
test('unclosed delimiter reports, does not throw', () => {
  const r = R('hello $x^2'); assert.match(r.errs[0], /Unclosed \$/); assert.match(r.html, /class="open"/);
  assert.match(R('\\begin{aligned} a').errs[0], /Unclosed/);
});
test('math errors collected', () => assert.equal(R('$BAD$').errs.length, 1));
test('anchors mark text and math and tag them', () => {
  const src = 'so $x^2$ here', a = anchorsFor([{ anchor: 'x^2', severity: 'error' }], src);
  assert.equal(a[0].s, 4); assert.equal(a[0].e, 7);
  const html = R(src, { anchors: [{ ...a[0], s: 3, e: 8 }] }).html;
  assert.match(html, /mj fp s-error/); assert.match(html, /<sup class="tg s-error">1<\/sup>/);
  const t = R('plain words', { anchors: [{ s: 6, e: 11, sev: 'warn', n: 2 }] }).html;
  assert.match(t, /plain <span class="fp s-warn"[^>]*>words<\/span><sup class="tg s-warn">2<\/sup>/);
});
test('missing anchor gets s=-1; bad severity becomes note', () => {
  const a = anchorsFor([{ anchor: 'zzz', severity: 'weird' }], 'abc');
  assert.equal(a[0].s, -1); assert.equal(a[0].sev, 'note');
});

test('percent: comment hidden, \\% prints a bare percent, \\\\% is break plus comment', () => {
  assert.equal(R('50 % off').html.trim(), '50');
  assert.equal(R('50\\% off').html, '50% off');
  assert.ok(R('a\\\\% hidden').html.startsWith('a<br>'));
  assert.ok(!R('a\\\\% hidden').html.includes('hidden'));
  assert.equal(R('R\\&D \\#1 a\\_b').html, 'R&amp;D #1 a_b');
  assert.match(R('$5\\%$').html, /<m>5\\%<\/m>/);
});

test('wide statements space commas but leave \\, alone', () => {
  const seen = []; render('$f(x,y)$ and $2x\\,dx$', { tex: s => { seen.push(s); return ''; }, wide: true });
  assert.deepEqual(seen, ['f(x,\\, y)', '2x\\,dx']);
});
