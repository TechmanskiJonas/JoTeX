// Pure keystroke engine for the JoTeX editor. No DOM: (value, selection, key) -> edit.
// keystroke(v, s, en, key, shift) returns null (let the browser handle the key),
// 'block' (swallow the key), or { value, start, end } (apply this state).

const PAIRS = { '(': ')', '[': ']', '{': '}' };
const CLOSE = { ')': '(', ']': '[', '}': '{' };

export const isEsc = (v, i) => { let k = 0; while (i - 1 - k >= 0 && v[i - 1 - k] === '\\') k++; return k % 2 === 1; };
// Blank out %-comments (to end of line), keeping every offset. A % is a comment unless an odd run of backslashes precedes it.
export function stripComments(src) {
  let out = '', i = 0;
  while (i < src.length) {
    if (src[i] === '%' && !isEsc(src, i)) { let j = src.indexOf('\n', i); if (j < 0) j = src.length; out += ' '.repeat(j - i); i = j; }
    else out += src[i++];
  }
  return out;
}
// The paragraph around position s (blank lines end paragraphs; TeX math cannot cross them), comments removed.
export function paragraph(v, s) {
  const before = v.slice(0, s), after = v.slice(s);
  const a = before.search(/\n[ \t]*\n(?![\s\S]*\n[ \t]*\n)/), m = after.match(/\n[ \t]*\n/);
  return stripComments(v.slice(a < 0 ? 0 : a, m ? s + m.index : v.length));
}
export function bal(v, o, c) { let n = 0; for (let i = 0; i < v.length; i++) { if (isEsc(v, i)) continue; if (v[i] === o) n++; else if (v[i] === c) n--; } return n; }
export function escBal(v, o, c) { let n = 0; for (let i = 0; i < v.length - 1; i++) { if (v[i] !== '\\' || isEsc(v, i)) continue; if (v[i + 1] === o) n++; else if (v[i + 1] === c) n--; i++; } return n; }
export function dollars(v) { let n = 0; for (let i = 0; i < v.length; i++) if (v[i] === '$' && !isEsc(v, i)) n++; return n; }

// Pairs that Backspace removes together, longest first.
const BS = [['\\left\\{', '\\right\\}'], ['\\left(', '\\right)'], ['\\left[', '\\right]'], ['\\left|', '\\right|'], ['\\[', '\\]'], ['\\(', '\\)'], ['\\{', '\\}'], ['(', ')'], ['[', ']'], ['{', '}'], ['$', '$']];
// Commands whose name, once typed, gets brace arguments.
export const CMDS = { frac: 2, dfrac: 2, tfrac: 2, binom: 2, dbinom: 2, tbinom: 2, sqrt: 1, text: 1, textbf: 1, textit: 1, mathrm: 1, mathbf: 1, mathit: 1, mathcal: 1, mathbb: 1,
  boldsymbol: 1, operatorname: 1, hat: 1, bar: 1, vec: 1, tilde: 1, dot: 1, ddot: 1, overline: 1, underline: 1, widehat: 1, widetilde: 1, overbrace: 1, underbrace: 1, begin: 1, end: 1 };
// Real LaTeX commands that start with a brace-taking name: after \dot we must wait (it may become \dots).
const LONGER = ['dots', 'dotsb', 'dotsc', 'dotsi', 'dotsm', 'dotso', 'doteq', 'dotplus', 'barwedge', 'endgroup', 'endcsname', 'textsc', 'textsf', 'textsl', 'texttt', 'textup', 'textrm', 'textnormal'];
const AMBIG = name => Object.keys(CMDS).some(c => c !== name && c.startsWith(name)) || LONGER.some(c => c.startsWith(name));
const OPEN_LINES = [['\\[', '\\]'], ['\\(', '\\)'], ['$$', '$$'], ['{', '}'], ['(', ')'], ['[', ']']];

// Tab target: inside a {...} group on this line, jump to the start of the next argument, else past the closing brace.
export function nextArg(v, s) {
  const ls = v.lastIndexOf('\n', s - 1) + 1; let le = v.indexOf('\n', s); if (le < 0) le = v.length;
  let d = 0, open = -1;
  for (let i = s - 1; i >= ls; i--) { if (isEsc(v, i)) continue; if (v[i] === '}') d++; else if (v[i] === '{') { if (d === 0) { open = i; break; } d--; } }
  if (open < 0) return null;
  d = 0;
  for (let i = s; i < le; i++) { if (isEsc(v, i)) continue; if (v[i] === '{') d++; else if (v[i] === '}') { if (d === 0) return v[i + 1] === '{' ? i + 2 : i + 1; d--; } }
  return null;
}

export function keystroke(v, s, en, k, shift = false) {
  const sel = v.slice(s, en);
  const vp = paragraph(v, s); // counts below look only at the current paragraph, outside comments
  const st = (value, start, end = start) => ({ value, start, end });
  const put = (txt, from, to, caret) => { const value = v.slice(0, from) + txt + v.slice(to); const pos = from + txt.length; return st(value, caret ?? pos, caret ?? pos); };
  const moveTo = p => st(v, p);
  const before = n => v.slice(Math.max(0, s - n), s);
  // After a } closes \begin{env}, add the matching \end{env} on its own line.
  const envAfter = (state, pos) => {
    const m = state.value.slice(0, pos).match(/\\begin\{([A-Za-z*]+)\}$/);
    if (!m || state.value.slice(pos).replace(/^\s*/, '').startsWith('\\end{' + m[1] + '}')) return state;
    const value = state.value.slice(0, pos) + '\n  \n\\end{' + m[1] + '}' + state.value.slice(pos);
    return st(value, pos + 3);
  };

  if (/^[A-Za-z]$/.test(k) && !sel && v[s] !== '{') {
    const m = (v.slice(0, s) + k).match(/\\([A-Za-z]+)$/);
    if (m && CMDS[m[1]] && !AMBIG(m[1]) && !isEsc(v, s - m[1].length)) return put(k + '{}'.repeat(CMDS[m[1]]), s, s, s + 2);
  }
  if (k === ' ' && !sel && v[s] !== '{') {
    const m = v.slice(0, s).match(/\\([A-Za-z]+)$/);
    if (m && CMDS[m[1]] && AMBIG(m[1]) && !isEsc(v, s - m[1].length - 1)) return put('{}'.repeat(CMDS[m[1]]), s, s, s + 1);
  }
  if (k === 'ArrowRight' && !sel && !shift) {
    if (v.slice(s, s + 2) === '}{') return moveTo(s + 2);
    if (v[s] === '}' && /\\begin\{[A-Za-z*]+$/.test(v.slice(0, s))) return envAfter(moveTo(s + 1), s + 1);
  }
  if (k === '$') {
    if (isEsc(v, s)) return null;
    if (sel) return put('$' + sel + '$', s, en);
    if (v[s - 1] === '$' && v[s] === '$' && v[s - 2] !== '$') return put('$$', s, s, s + 1);
    if (v[s] === '$' && dollars(vp) % 2 === 0) return moveTo(s + 1);
    if (dollars(vp) % 2 === 1) return null;
    return put('$$', s, s, s + 1);
  }
  if (k === '|' && before(5) === '\\left' && !isEsc(v, s - 5)) return put('|\\right|', s, en, s + 1);
  if (k === '{' && !sel && !isEsc(v, s)) {
    if (v[s] === '{') return moveTo(s + 1);
    if (v[s - 1] === '{' && v[s] === '}' && /\\[A-Za-z]+$/.test(v.slice(0, s - 1))) return 'block';
  }
  if (k === '[' && !sel && v.slice(0, s).endsWith('\\sqrt{') && v[s] === '}' && !isEsc(v, s - 6)) return st(v.slice(0, s - 1) + '[]{' + v.slice(s), s);
  if (PAIRS[k]) {
    const c = PAIRS[k];
    if (isEsc(v, s)) {
      if (k === '{' && before(6) === '\\left\\') return put('{' + sel + '\\right\\}', s, en, s + 1 + sel.length);
      if (!sel && escBal(vp, k, c) < 0) return null;
      return put(k + sel + '\\' + c, s, en, s + 1 + sel.length);
    }
    if (before(5) === '\\left' && !isEsc(v, s - 5)) return put(k + sel + '\\right' + c, s, en, s + 1 + sel.length);
    if (sel) return put(k + sel + c, s, en);
    if (bal(vp, k, c) < 0) return null;
    if (s < v.length && !/[\s)\]}$,.;:^_=+\-\\]/.test(v[s])) return null;
    return put(k + c, s, s, s + 1);
  }
  if (CLOSE[k] && !sel) {
    if (isEsc(v, s)) {
      const o = CLOSE[k];
      if (v.slice(s, s + 2) === '\\' + k && escBal(v.slice(0, s - 1) + v.slice(s), o, k) <= 0) return st(v.slice(0, s - 1) + v.slice(s), s + 1);
      if (v.slice(s, s + 8) === '\\right\\' + k) return st(v.slice(0, s - 1) + v.slice(s), s + 7);
      return null;
    }
    if (v.slice(s, s + 7) === '\\right' + k) return moveTo(s + 7);
    if (v[s] === k && bal(vp, CLOSE[k], k) <= 0) return k === '}' ? envAfter(moveTo(s + 1), s + 1) : moveTo(s + 1);
    if (k === '}') { const r = put('}', s, s); return envAfter(r, s + 1); }
    return null;
  }
  if (k === 'Backspace' && !sel && s > 0) {
    for (const [o, c] of BS) {
      if (before(o.length) === o && v.slice(s, s + c.length) === c && !isEsc(v, s - o.length)) return put('', s - o.length, s + c.length);
    }
  }
  if (k === 'Enter' && !shift && !sel) {
    const ind = (v.slice(v.lastIndexOf('\n', s - 1) + 1, s).match(/^[ \t]*/) || [''])[0];
    for (const [o, c] of OPEN_LINES) {
      if (before(o.length) === o && v.slice(s, s + c.length) === c && (o.length === 2 || !isEsc(v, s - 1)))
        return put('\n' + ind + '  \n' + ind, s, s, s + 1 + ind.length + 2);
    }
    return put('\n' + ind, s, s, s + 1 + ind.length);
  }
  if (k === 'Tab' && !shift && !sel) { const j = nextArg(v, s); if (j !== null) return moveTo(j); }
  if (k === 'Tab' && !shift) return put('  ', s, en);
  return null;
}

// Apply one key to a full state, falling back to plain insertion. Used by tests and the pure-JS driver.
export function applyKey(state, key, shift = false) {
  const r = keystroke(state.value, state.start, state.end, key, shift);
  if (r === 'block') return state;
  if (r) return r;
  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    const p = key === 'ArrowRight' ? Math.min(state.value.length, state.end + 1) : Math.max(0, state.start - 1);
    return { value: state.value, start: p, end: p };
  }
  if (key.length === 1) {
    const value = state.value.slice(0, state.start) + key + state.value.slice(state.end);
    return { value, start: state.start + 1, end: state.start + 1 };
  }
  return state;
}

// True when position s is inside math: $..$, $$..$$, \(..\), \[..\] or a top-level math environment.
const MATH_ENVS = /^(equation|equation\*|align|align\*|gather|gather\*|multline|multline\*|eqnarray|eqnarray\*|displaymath|math)$/;
export function inMath(v, s) {
  const t = stripComments(v.slice(0, s)); let mode = null; const envs = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\') {
      const n = t[i + 1];
      if (!mode && (n === '(' || n === '[')) { mode = n; i++; continue; }
      if ((mode === '(' && n === ')') || (mode === '[' && n === ']')) { mode = null; i++; continue; }
      const b = /^\\(begin|end)\{([^}]*)\}/.exec(t.slice(i));
      if (b && MATH_ENVS.test(b[2]) && (!mode || mode === 'env')) {
        if (b[1] === 'begin') { envs.push(b[2]); mode = 'env'; } else { envs.pop(); if (!envs.length) mode = null; }
        i += b[0].length - 1; continue;
      }
      i++; continue;
    }
    if (t[i] === '$') {
      const dd = t[i + 1] === '$';
      if (!mode) { mode = dd ? '$$' : '$'; if (dd) i++; }
      else if (mode === '$$' && dd) { mode = null; i++; }
      else if (mode === '$') mode = null;
    }
  }
  return mode !== null;
}
// Wrap a math snippet in $..$ (or \[..\] if multi-line) when it is inserted outside math.
export function mathWrap(v, s, snip) {
  if (/^(\$|\\\[|\\\(|\\text)/.test(snip) || inMath(v, s)) return snip;
  if (snip.includes('\n')) return '\\[\n' + snip.replace(/^/gm, '  ') + '\n\\]';
  return (v[s - 1] === '$' ? ' ' : '') + '$' + snip + '$' + (v[s] === '$' ? ' ' : '');
}
