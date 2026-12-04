// Preview renderer: LaTeX text with $..$, $$..$$, \[..\], \(..\), top-level environments -> HTML.
// `tex(src, display, errs)` is injected (MathJax in the browser, a stub in tests) and returns an HTML string.
// anchors: [{s, e, sev, n}] source ranges to outline and tag. Math wrappers carry data-s/data-e for click-to-source.
import { esc } from '../editor/highlight.js';

const OPEN = [['$$', '$$', true], ['\\[', '\\]', true], ['\\(', '\\)', false], ['$', '$', false]];
const escAt = (v, i) => { let k = 0; while (i - 1 - k >= 0 && v[i - 1 - k] === '\\') k++; return k % 2 === 1; };

// Blank out %-comments (to end of line) but keep every character offset. A % is a comment unless an odd run of backslashes precedes it.
export function stripComments(src) {
  let out = '', i = 0;
  while (i < src.length) {
    if (src[i] === '%' && !escAt(src, i)) { let j = src.indexOf('\n', i); if (j < 0) j = src.length; out += ' '.repeat(j - i); i = j; }
    else out += src[i++];
  }
  return out;
}

export function render(src, { tex, errs = [], wide = false, anchors = [] }) {
  src = stripComments(src); // hide comments, keep offsets
  let out = '', i = 0;
  // text mode: \\ \newline \par break lines; \% \& \# \_ \{ \} print the bare character
  const text0 = s => esc(s.replace(/\\\\|\\newline\b|\\par\b|\\n(?![A-Za-z])|\\([%&#_{}])/g, (m, c) => c || '\n')).replace(/\n/g, '<br>');
  const hits = (a, b) => anchors.filter(x => x.s >= 0 && x.s < b && x.e > a);
  const tags = list => list.map(x => '<sup class="tg s-' + x.sev + '">' + x.n + '</sup>').join('');
  const textAt = (a, b) => {
    const cuts = new Set([a, b]); hits(a, b).forEach(x => { if (x.s > a) cuts.add(x.s); if (x.e < b) cuts.add(x.e); });
    const pts = [...cuts].sort((p, q) => p - q); let h = '';
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[k], p1 = pts[k + 1], body = text0(src.slice(p0, p1).replace(/\\\$/g, '$')), on = hits(p0, p1);
      h += on.length ? '<span class="fp s-' + on[0].sev + '" data-s="' + p0 + '" data-e="' + p1 + '">' + body + '</span>' + tags(anchors.filter(x => x.e === p1 && x.s >= 0)) : body;
    }
    return h;
  };
  const mathAt = (a, b, html, display) => {
    const on = hits(a, b), at = ' data-s="' + a + '" data-e="' + b + '"';
    if (!on.length) return '<span class="mj' + (display ? ' disp' : '') + '"' + at + '>' + html + '</span>';
    return display ? '<div class="mj fp s-' + on[0].sev + '"' + at + '>' + html + tags(on) + '</div>'
      : '<span class="mj fp s-' + on[0].sev + '"' + at + '>' + html + '</span>' + tags(on);
  };
  while (i < src.length) {
    let best = null;
    for (const d of OPEN) {
      let p = src.indexOf(d[0], i);
      while (p > 0 && d[0] === '$' && src[p - 1] === '\\') p = src.indexOf('$', p + 1);
      if (p >= 0 && (!best || p < best.p)) best = { p, d };
    }
    const bm = /\\begin\{([A-Za-z*]+)\}/g; bm.lastIndex = i; const bx = bm.exec(src);
    if (bx && !escAt(src, bx.index) && (!best || bx.index < best.p)) {
      const endTag = '\\end{' + bx[1] + '}', c2 = src.indexOf(endTag, bx.index);
      out += textAt(i, bx.index - 1 >= i && src[bx.index - 1] === '\n' ? bx.index - 1 : bx.index);
      if (c2 < 0) { out += '<span class="open">' + esc(bx[0]) + '</span>' + text0(src.slice(bx.index + bx[0].length)); errs.push('Unclosed ' + bx[0] + ' (still typing?)'); break; }
      out += mathAt(bx.index, c2 + endTag.length, tex(src.slice(bx.index, c2 + endTag.length), true, errs), true); i = c2 + endTag.length; if (src[i] === '\n') i++; continue;
    }
    if (!best) { out += textAt(i, src.length); break; }
    const { p, d } = best;
    out += textAt(i, d[2] && p - 1 >= i && src[p - 1] === '\n' ? p - 1 : p);
    const c = src.indexOf(d[1], p + d[0].length);
    if (c < 0) { out += '<span class="open">' + esc(d[0]) + '</span>' + text0(src.slice(p + d[0].length)); errs.push('Unclosed ' + d[0] + ' (still typing?)'); break; }
    let m = src.slice(p + d[0].length, c); if (wide) m = m.replace(/,(?!\})\s*/g, ',\;\\, ');
    out += mathAt(p, c + d[1].length, tex(m, d[2], errs), d[2]);
    i = c + d[1].length; if (d[2] && src[i] === '\n') i++;
  }
  return out;
}

// Resolve feedback items against the student's current text. Missing anchors get s = -1.
export const SEVS = ['error', 'warn', 'note', 'ok'];
export const sevOf = v => SEVS.includes(v) ? v : 'note';
export function anchorsFor(items, txt) {
  return items.map((f, k) => {
    const a = f.anchor ? String(f.anchor) : '', s = a ? txt.indexOf(a) : -1;
    return { ...f, sev: sevOf(f.severity ?? f.sev), anchor: a, n: k + 1, s, e: s >= 0 ? s + a.length : -1 };
  });
}
