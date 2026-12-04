// Autocomplete popup for \commands: fuzzy-ish prefix match, rendered symbols, keyboard and tap to accept.
import { COMMANDS, SAMPLE } from './commands.js';
import { isEsc } from './engine.js';

export function attachComplete(editor, { tex } = {}) {
  const ta = editor.el, host = ta.parentElement;
  const box = document.createElement('div'); box.className = 'jx-ac'; box.setAttribute('role', 'listbox'); box.hidden = true; host.appendChild(box);
  const mirror = document.createElement('div'); mirror.className = 'jx-mirror'; mirror.setAttribute('aria-hidden', 'true'); host.appendChild(mirror);
  let items = [], idx = 0, start = -1;
  const cache = new Map();
  const glyph = (name, snip) => {
    if (!tex) return '';
    const src = SAMPLE[name] || (/^[A-Za-z]+$/.test(name) ? '\\' + name : '');
    if (!src) return '';
    if (!cache.has(src)) { const errs = []; cache.set(src, tex(src, false, errs)); if (errs.length) cache.set(src, ''); }
    return cache.get(src);
  };
  const score = (name, q) => name === q ? 0 : name.startsWith(q) ? 1 + name.length / 100 : name.includes(q) ? 3 : 99;
  const close = () => { box.hidden = true; items = []; start = -1; };
  const caretXY = () => {
    mirror.textContent = ta.value.slice(0, start); const m = document.createElement('span'); m.textContent = '\u200b'; mirror.appendChild(m);
    return { x: m.offsetLeft, y: m.offsetTop + 22 };
  };
  const draw = () => {
    box.innerHTML = items.map((c, i) => `<div class="jx-ac-i" role="option" data-i="${i}" aria-selected="${i === idx}"><span class="g">${glyph(c[0], c[1])}</span><span class="n">\\${c[0]}</span><span class="l">${c[2] || ''}</span></div>`).join('');
    const sel = box.children[idx]; if (sel) sel.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    if (ta.selectionStart !== ta.selectionEnd) return close();
    const before = ta.value.slice(0, ta.selectionStart), m = before.match(/\\([A-Za-z]*)$/);
    if (!m || m[1].length < 1 || isEsc(before, before.length - m[0].length + 0)) return close();
    const bs = before.length - m[0].length; if (isEsc(ta.value, bs)) return close();
    const q = m[1].toLowerCase();
    items = COMMANDS.map(c => [c, score(c[0].toLowerCase().replace(/[^a-z]/g, ''), q)]).filter(x => x[1] < 99).sort((a, b) => a[1] - b[1]).slice(0, 8).map(x => x[0]);
    if (!items.length || (items.length === 1 && '\\' + items[0][0] === m[0] && !items[0][1].includes('#'))) return close();
    start = bs; idx = 0; draw();
    const p = caretXY(); box.style.left = Math.min(p.x, Math.max(0, host.clientWidth - 230)) + 'px'; box.style.top = p.y + 'px'; box.hidden = false;
  };
  const accept = i => {
    const c = items[i]; if (!c) return; const end = ta.selectionStart; let snip = c[1];
    let caret = snip.indexOf('#'); snip = snip.replace('#', ''); if (caret < 0) caret = snip.length;
    const from = start; close(); editor.replaceRange(from, end, snip, from + caret);
  };
  ta.addEventListener('input', update);
  ta.addEventListener('click', close);
  ta.addEventListener('blur', () => setTimeout(close, 120));
  ta.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); idx = (idx + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; draw(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); accept(idx); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, true);
  box.addEventListener('pointerdown', e => { const r = e.target.closest('.jx-ac-i'); if (r) { e.preventDefault(); accept(+r.dataset.i); } });
  return { close };
}
