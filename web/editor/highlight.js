// Syntax highlighter: LaTeX source -> HTML string for the <pre> under the textarea.
// anchors: [{s, e, sev, n}] character ranges to mark with severity colour and number tag.
export const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MATHENV = /^(aligned|align\*?|equation\*?|gather\*?|cases|matrix|pmatrix|bmatrix|split|array)$/;

export function highlight(src, anchors = []) {
  anchors = anchors.filter(x => x.s >= 0);
  let out = '', i = 0, math = false, env = 0, pos = 0;
  const span = (cls, t) => {
    let k = 0, h = '';
    while (k < t.length) {
      const a = pos + k, end = pos + t.length; let nb = end;
      for (const x of anchors) { if (x.s > a && x.s < nb) nb = x.s; if (x.e > a && x.e < nb) nb = x.e; }
      const piece = t.slice(k, nb - pos), on = anchors.filter(x => x.s <= a && x.e > a), cl = cls ? [cls] : [];
      let attr = '';
      if (on.length) { cl.push('fx', 's-' + on[0].sev); const st = on.filter(x => x.s === a); if (st.length) attr = ' data-n="' + st.map(x => x.n).join(',') + '"'; }
      // never let a span cross a newline, so the output can be split into one block per line
      h += piece.split('\n').map((seg, j) => !seg ? '' : cl.length ? '<span class="' + cl.join(' ') + '"' + (j ? '' : attr) + '>' + esc(seg) + '</span>' : esc(seg)).join('\n');
      k = nb - pos;
    }
    pos += t.length; return h;
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === '%') { let j = src.indexOf('\n', i); if (j < 0) j = src.length; out += span('k', src.slice(i, j)); i = j; continue; }
    if (ch === '\\') {
      const nx = src[i + 1] || '';
      if (/[A-Za-z]/.test(nx)) {
        let j = i + 1; while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
        const name = src.slice(i + 1, j); out += span('c', src.slice(i, j));
        const bm = (name === 'begin' || name === 'end') ? src.slice(j).match(/^\{([A-Za-z*]+)\}/) : null;
        if (bm && MATHENV.test(bm[1])) {
          out += span('b', '{') + span('c', bm[1]) + span('b', '}'); j += bm[0].length;
          if (name === 'begin') { if (!math) { math = 'env'; env = 1; } else if (math === 'env') env++; }
          else if (math === 'env' && --env === 0) math = false;
        }
        i = j; continue;
      }
      if (nx === '[' || nx === '(') { out += span('d', ch + nx); math = 'br'; i += 2; continue; }
      if (nx === ']' || nx === ')') { out += span('d', ch + nx); if (math === 'br') math = false; i += 2; continue; }
      if (nx === '\\') { out += span('o', '\\\\'); i += 2; continue; }
      out += span(math ? 'm' : 'c', ch + nx); i += 2; continue;
    }
    if (ch === '$') {
      const dd = src[i + 1] === '$'; out += span('d', dd ? '$$' : '$'); i += dd ? 2 : 1;
      if (!math) math = dd ? 'dd' : 'd'; else if ((math === 'dd') === dd) math = false; continue;
    }
    if (ch === '{' || ch === '}') { out += span('b', ch); i++; continue; }
    if (math && (ch === '^' || ch === '_' || ch === '&')) { out += span('o', ch); i++; continue; }
    let j = i; while (j < src.length && !/[%\\${}^_&]/.test(src[j])) j++;
    if (j === i) j = i + 1;
    out += span(math ? 'm' : '', src.slice(i, j)); i = j;
  }
  return out + '\n';
}

// One HTML string per source line (for line numbers and the current-line highlight).
export const highlightLines = (src, anchors) => highlight(src, anchors).slice(0, -1).split('\n');
