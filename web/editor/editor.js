// JoTeX editor: transparent <textarea> over a highlighted <pre>, with the keystroke engine and own undo/redo.
import { keystroke } from './engine.js';
import { highlightLines } from './highlight.js';

export function createEditor(host, { value = '', label = 'LaTeX', onChange = () => {}, placeholder = '', lineNumbers = true } = {}) {
  host.classList.add('jx-ed'); host.classList.toggle('nums', lineNumbers);
  host.innerHTML = '<pre class="jx-hl" aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>';
  const pre = host.firstChild, ta = host.lastChild;
  ta.setAttribute('aria-label', label); ta.placeholder = placeholder; ta.value = value;
  let anchors = [], undo = [], redo = [], lastKind = '', lastT = 0, cur = -1;
  const snap = () => ({ v: ta.value, s: ta.selectionStart, e: ta.selectionEnd });
  const draw = () => {
    pre.innerHTML = highlightLines(ta.value, anchors).map(l => '<div class="l">' + (l || '\u200b') + '</div>').join('');
    cur = -1; mark(); ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px';
  };
  const mark = () => { // highlight the caret's line
    let n = 0; const s = ta.selectionStart; for (let i = 0; i < s; i++) if (ta.value.charCodeAt(i) === 10) n++;
    if (n === cur) return; pre.children[cur]?.classList.remove('cur'); pre.children[n]?.classList.add('cur'); cur = n;
  };
  for (const ev of ['keyup', 'click', 'focus', 'select']) ta.addEventListener(ev, mark);
  document.addEventListener('selectionchange', () => { if (document.activeElement === ta) mark(); });
  const push = kind => { // coalesce runs of plain typing into one undo step
    const now = Date.now();
    if (!(kind === 'type' && lastKind === 'type' && now - lastT < 900)) { undo.push(snap()); if (undo.length > 300) undo.shift(); }
    lastKind = kind; lastT = now; redo = [];
  };
  const apply = (r, kind) => {
    push(kind); ta.value = r.value; ta.setSelectionRange(r.start, r.end); draw(); onChange(ta.value);
  };
  const restore = from => { const t = from.pop(); if (!t) return; (from === undo ? redo : undo).push(snap()); ta.value = t.v; ta.setSelectionRange(t.s, t.e); lastKind = ''; draw(); onChange(ta.value); };

  ta.addEventListener('beforeinput', e => { // plain typing/deleting/pasting: record an undo step before the browser applies it
    if (e.inputType === 'historyUndo') { e.preventDefault(); restore(undo); }
    else if (e.inputType === 'historyRedo') { e.preventDefault(); restore(redo); }
    else if (e.defaultPrevented) return;
    else {
      // Soft keyboards (Android/iOS) often send keydown with key "Unidentified"; run the engine from beforeinput instead.
      const key = e.isComposing ? null : e.inputType === 'insertText' && e.data && [...e.data].length === 1 ? e.data
        : e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph' ? 'Enter' : e.inputType === 'deleteContentBackward' ? 'Backspace' : null;
      const r = key && keystroke(ta.value, ta.selectionStart, ta.selectionEnd, key, false);
      if (r) { e.preventDefault(); if (r !== 'block' && r.value !== ta.value) apply(r, 'edit'); else if (r !== 'block') ta.setSelectionRange(r.start, r.end); }
      else push(e.inputType === 'insertText' ? 'type' : 'other');
    }
  });
  ta.addEventListener('input', () => { draw(); onChange(ta.value); });
  ta.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); restore(e.shiftKey ? redo : undo); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'y') { e.preventDefault(); restore(redo); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = keystroke(ta.value, ta.selectionStart, ta.selectionEnd, e.key, e.shiftKey);
    if (!r) return;
    e.preventDefault();
    if (r === 'block') return;
    const same = r.value === ta.value;
    if (same) ta.setSelectionRange(r.start, r.end); else apply(r, 'edit');
  });
  new ResizeObserver(draw).observe(host);
  draw();
  return {
    el: ta,
    get value() { return ta.value; },
    set value(v) { ta.value = v; undo = []; redo = []; draw(); },
    setAnchors(a) { anchors = a; draw(); },
    focus() { ta.focus(); },
    select(s, e = s) { ta.focus(); ta.setSelectionRange(s, e); mark(); },
    undo() { restore(undo); }, redo() { restore(redo); },
    selectAll() { ta.focus(); ta.select(); },
    clear() { if (ta.value) apply({ value: '', start: 0, end: 0 }, 'edit'); ta.focus(); },
    setLineNumbers(on) { host.classList.toggle('nums', on); draw(); },
    replaceRange(from, to, text, caret) { apply({ value: ta.value.slice(0, from) + text + ta.value.slice(to), start: caret ?? from + text.length, end: caret ?? from + text.length }, 'edit'); },
    onCaret(fn) { for (const ev of ['keyup', 'click', 'focus', 'input', 'select']) ta.addEventListener(ev, () => fn(ta.selectionStart, ta.value)); document.addEventListener('selectionchange', () => { if (document.activeElement === ta) fn(ta.selectionStart, ta.value); }); },
    insert(text) { const s = ta.selectionStart; apply({ value: ta.value.slice(0, s) + text + ta.value.slice(ta.selectionEnd), start: s + text.length, end: s + text.length }, 'edit'); },
  };
}
