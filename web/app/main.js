import { createEditor } from '../editor/editor.js';
import { mathWrap } from '../editor/engine.js';
import { attachComplete } from '../editor/complete.js';
import { render, anchorsFor } from '../render/render.js';
import { loadMathJax } from '../render/mathjax.js';
import { esc } from '../editor/highlight.js';
import { REFERENCE } from '../editor/reference.js';
import * as store from './store.js';
import { createHost } from './host.js';

const embed = document.body.dataset.embed === '1';
const VERSION = '0.3.0', REPO = 'https://github.com/TechmanskiJonas/JoTeX';
const recentErrors = []; // last few script errors, included (opt-out) in feedback
const noteErr = m => { recentErrors.push(String(m).slice(0, 200)); if (recentErrors.length > 5) recentErrors.shift(); };
window.addEventListener('error', e => noteErr(e.message)); window.addEventListener('unhandledrejection', e => noteErr(e.reason?.message || e.reason));
const $ = (s, r = document) => r.querySelector(s);
const API = /^(localhost|127\.0\.0\.1|.*\.workers\.dev)$/.test(location.hostname) ? '' : 'https://jotex.jonas4.workers.dev';
const host = embed ? createHost() : null;
const transport = embed ? store.hostTransport(host) : store.httpTransport(API);
const S = { pad: null, tex: null, texBase: null, cards: new Map(), filter: 'All', view: store.pref.get('view') || 'split', status: '' };

const ICON = {
  scratch: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l1-3.5L11 2.5l2.5 2.5-7 7L3 13z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  problemset: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
};

document.getElementById('app').innerHTML = `
<div class="jx" data-view="${S.view}">
  <aside class="rail" id="rail" aria-label="Your pads">
    <div class="rail-top"><span class="logo">JoTeX</span><button class="icon" id="railClose" aria-label="Close menu">✕</button></div>
    <div class="rail-new"><button class="primary" id="newBtn" aria-haspopup="menu" aria-expanded="false"><span>New</span></button>
      <div class="menu" id="newMenu" role="menu" hidden>${Object.entries(store.TYPES).map(([k, v]) => `<button role="menuitem" data-new="${k}">${ICON[k]}<span>${v.label}</span></button>`).join('')}</div></div>
    <input class="search" id="search" type="search" placeholder="Search" aria-label="Search pads">
    <nav id="list" class="list"></nav>
  </aside>
  <div class="scrim" id="scrim" hidden></div>
  <div class="col">
    <header class="bar">
      <button class="icon" id="railOpen" aria-label="Open menu"><svg viewBox="0 0 16 16"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
      <input class="title" id="title" aria-label="Pad title" placeholder="Untitled" maxlength="200">
      <span class="status" id="status" role="status" aria-live="polite"></span>
      <div class="seg" id="seg" role="group" aria-label="View">${['write', 'preview', 'split'].map(v => `<button data-v="${v}" aria-pressed="${S.view === v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
      <button class="primary" id="check" hidden title="Ask Claude to check your work"><span>Check</span></button>
      <button class="icon" id="refBtn" aria-label="LaTeX reference" title="LaTeX reference"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7.5L13 5v8.5H3z M10.5 2.5V5H13" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M5.5 8h5M5.5 10.5h3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></button>
      <div class="more"><button class="icon" id="moreBtn" aria-label="More actions" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg></button>
        <div class="menu right" id="moreMenu" role="menu" hidden>
          <button role="menuitem" data-act="share">Share link</button>
          <button role="menuitem" data-act="copywork">Copy as text</button>
          <button role="menuitem" data-act="tex">Download .tex</button>
          <button role="menuitem" data-act="print">Print</button>
          <button role="menuitem" data-act="macros">Macros</button>
          <button role="menuitem" data-act="pin">Pin</button>
          <button role="menuitem" data-act="theme">Light theme</button>
          <div class="sz" role="group" aria-label="Text size"><span>Text size</span><button data-sz="-1" aria-label="Smaller text">A−</button><button data-sz="1" aria-label="Larger text">A+</button></div>
          <button role="menuitem" data-act="feedback">Feedback</button>
          <button role="menuitem" data-act="delete" class="danger">Delete</button>
        </div></div>
    </header>
    <div class="banner" id="banner" hidden></div>
    <main id="main" tabindex="-1"></main>
  </div>
</div>
<dialog id="switcher" aria-label="Switch pad"><input id="swq" type="search" placeholder="Search" aria-label="Switch pad"><div id="swl" class="list" role="listbox"></div></dialog>
<dialog id="feedback" aria-labelledby="fbh"><form id="fbForm" novalidate>
  <h3 id="fbh">Feedback</h3>
  <div class="kinds" role="radiogroup" aria-label="Type">${[['bug', 'Bug'], ['idea', 'Idea'], ['other', 'Other']].map(([v, l], i) => `<label><input type="radio" name="kind" value="${v}" ${i ? '' : 'checked'}><span>${l}</span></label>`).join('')}</div>
  <textarea id="fbMsg" rows="5" maxlength="3000" aria-label="Feedback"></textarea>
  <label class="check"><input type="checkbox" id="fbCtx" checked><span>Include system info</span></label>
  <details class="fbd"><summary>Preview</summary><pre id="fbPreview"></pre></details>
  <p id="fbStatus" class="fbstatus" role="status" aria-live="polite"></p>
  <div class="actions"><button type="button" id="fbCancel">Cancel</button><button type="button" class="primary" id="fbSend">Open on GitHub</button></div>
</form></dialog>
<dialog id="ref" class="sheet" aria-label="LaTeX reference"><div class="sheet-top"><input id="refq" type="search" placeholder="Search" aria-label="Search LaTeX reference"><button class="icon" id="refClose" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div><div id="refl" class="refl"></div></dialog>
<dialog id="macros" aria-label="Macros"><form><h3>Macros</h3><textarea id="macroText" rows="6" spellcheck="false" placeholder="\\newcommand{\\R}{\\mathbb{R}}"></textarea><div class="actions"><button type="button" id="macroCancel">Cancel</button><button type="button" class="primary" id="macroSave">Save</button></div></form></dialog>`;

// ---------- helpers ----------
const rel = t => { const d = (Date.now() - t) / 86400000; return d < 1 ? 'Today' : d < 7 ? 'This week' : 'Older'; };
const sevRank = { error: 3, warn: 2, note: 1, ok: 0 };
const setStatus = (s, msg) => { S.status = s; const el = $('#status'); el.dataset.s = s; el.textContent = { saving: 'Saving…', saved: 'Saved', dirty: '', error: 'Offline', gone: '', '': '' }[s] ?? ''; if (s === 'gone') banner(msg); };
const banner = msg => { const b = $('#banner'); b.hidden = !msg; b.textContent = msg || ''; };
const flash = (el, cls = 'jump') => { el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 900); };
const isRemote = () => store.isRemoteId(S.pad.id);
const sync = store.createSync(() => transport, { onChange: pad => onRemote(pad), onStatus: setStatus });
const texFor = pad => S.texBase ? S.texBase.with(pad.macros ? pad.macros.split('\n').filter(l => l.trim().startsWith('\\newcommand') || l.trim().startsWith('\\renewcommand') || l.trim().startsWith('\\DeclareMathOperator')).join('') : '') : null;
const rerender = () => { S.tex = texFor(S.pad); S.cards.forEach((_, id) => refreshCard(id)); };

// ---------- library rail ----------
function padRow(e, active) {
  return `<button class="row${active ? ' on' : ''}" data-id="${esc(e.id)}" ${active ? 'aria-current="page"' : ''}><span class="ic t-${e.type}">${ICON[e.type] || ''}</span><span class="tt">${esc(e.title || 'Untitled')}</span>${e.remote ? '<span class="dot" title="Shared with the AI"></span>' : ''}${e.notes ? `<span class="badge">${e.notes}</span>` : ''}${e.pinned ? '<span class="pin" title="Pinned">★</span>' : ''}</button>`;
}
function drawRail() {
  const q = $('#search').value.trim().toLowerCase(), all = store.listPads().filter(e => !q || (e.title || '').toLowerCase().includes(q));
  let html = '', last = '';
  for (const e of all) { const g = e.pinned ? 'Pinned' : rel(e.updated); if (g !== last) { html += `<h4>${g}</h4>`; last = g; } html += padRow(e, S.pad && e.id === S.pad.id); }
  $('#list').innerHTML = html || '<p class="muted pad">No pads</p>';
}

// ---------- pad view ----------
const LOADING = '<p class="muted pad">Loading…</p>';
async function openPad(id, { push = true } = {}) {
  let pad = store.loadPad(id);
  $('#main').innerHTML = LOADING; banner('');
  if (store.isRemoteId(id)) {
    try { const r = await transport.get(id); if (r) { pad = { ...(pad || {}), ...r }; } store.savePad(pad, { touch: false }); }
    catch (e) { if (!pad) { $('#main').innerHTML = `<p class="pad">${esc(e.message)}</p>`; return; } setStatus('error'); }
  }
  if (!pad) { $('#main').innerHTML = '<p class="pad muted">Not found</p>'; return; }
  if (!store.TYPES[pad.type]) pad.type = 'problemset';
  sync.stop(); S.pad = pad; S.filter = 'All'; store.setLast(id);
  if (push && location.hash !== '#/p/' + id && !embed) history.replaceState(null, '', '#/p/' + id);
  S.tex = texFor(pad); setStatus(''); buildMain(); drawRail(); $('#title').value = pad.title || '';
  $('#check').hidden = !(embed && isRemote()); 
  $('#moreMenu [data-act=pin]').textContent = store.listPads().find(x => x.id === id)?.pinned ? 'Unpin' : 'Pin';
  if (isRemote()) sync.start(pad);
  if (embed) host.updateModelContext(`JoTeX pad open in the panel: "${pad.title}" (worksheet_id ${pad.id}, ${pad.type}). Use get_work to read the student's LaTeX.`);
  closeRail();
}

function progressText() {
  const p = S.pad; if (p.type === 'scratch') return '';
  const n = p.problems.filter(x => x.work.trim()).length;
  return `${n}/${p.problems.length}`;
}

function buildMain() {
  const pad = S.pad, main = $('#main'); S.cards.clear();
  if (compact()) {
    const n = pad.problems.length, done = pad.problems.filter(x => x.work.trim()).length, notes = pad.feedback.length;
    const meta = pad.type === 'scratch' ? 'Scratchpad' : [`${n} problem${n === 1 ? '' : 's'}`, done ? `${done} answered` : '', notes ? `${notes} note${notes === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    main.innerHTML = `<div class="compactcard" id="openRow"><span class="ic">${ICON[pad.type] || ''}</span><div class="cc-t"><b>${esc(pad.title || 'Untitled')}</b><span>${esc(meta)}</span></div><button class="primary" id="openPanel"><span>Open</span></button></div>`;
    const open = () => host.requestDisplayMode('fullscreen').catch(() => {});
    $('#openRow').onclick = open; sizeInline(); return;
  }
  const sections = [...new Set(pad.problems.map(p => p.section).filter(Boolean))];
  main.innerHTML = `<div class="padhead">${pad.type !== 'scratch' ? `<span class="prog" id="prog">${esc(progressText())}</span>` : ''}${sections.length ? `<div class="chips" id="chips">${['All', ...sections].map(s => `<button data-sec="${esc(s)}" aria-pressed="${s === S.filter}"><span>${esc(s)}</span></button>`).join('')}</div>` : ''}</div><div class="cards t-${pad.type}" id="cards"></div>${pad.type !== 'scratch' && !isRemote() ? '<div class="addwrap"><button id="addProblem" aria-label="Add problem">+</button></div>' : ''}`;
  const host_ = $('#cards'); pad.problems.forEach(p => host_.appendChild(buildCard(p))); applyFilter();
  main.scrollTop = 0;
}
const TYPE_LABEL = p => (store.TYPES[p.type] || store.TYPES.problemset).label;
const compact = () => embed && host.context.displayMode === 'inline';

function buildCard(p) {
  const pad = S.pad, el = document.createElement('article'); el.className = 'card'; el.dataset.id = p.id; el.dataset.sec = p.section || '';
  const scratch = pad.type === 'scratch';
  el.innerHTML = `${scratch ? '' : `<div class="chead"><h2>${esc(p.id)}</h2><span class="meta">${esc(p.section || '')}${p.points != null ? `${p.section ? ' · ' : ''}${p.points} pts` : ''}</span></div><div class="q" data-q></div>`}
  <div class="panes"><div class="pane w"><div class="ph"><span>LaTeX</span><div class="blk"><button class="icon sm" data-blkbtn aria-label="Code actions" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg></button><div class="menu right" data-blkmenu role="menu" hidden>
    <button role="menuitem" data-b="copy">Copy</button><button role="menuitem" data-b="download">Download</button>
    <button role="menuitem" data-b="undo">Undo</button><button role="menuitem" data-b="redo">Redo</button>
    <button role="menuitem" data-b="all">Select all</button><button role="menuitem" data-b="clear">Clear</button>
    <button role="menuitemcheckbox" data-b="nums" aria-checked="${lineNums()}">Line numbers</button></div></div></div><div class="ed" data-ed></div><div class="mini" data-mini hidden></div></div><div class="pane p"><div class="ph"><span>Preview</span></div><div class="jx-prev" data-prev aria-label="Preview of ${esc(p.id)}"></div><div class="errs" data-errs></div></div></div>
  <div class="notes" data-notes></div>`;
  let raf = 0;
  const ed = createEditor($('[data-ed]', el), { onChange: v => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => onWork(p.id, v)); }, value: p.work, label: scratch ? 'LaTeX' : `Answer ${p.id}`, placeholder: '', lineNumbers: lineNums() });
  const rec = { el, ed, mjReady: false }; S.cards.set(p.id, rec);
  ed.el.addEventListener('focus', () => { S.lastEd = ed; });
  menu($('[data-blkbtn]', el), $('[data-blkmenu]', el));
  $('[data-blkmenu]', el).addEventListener('click', async e => {
    const b = e.target.closest('[data-b]')?.dataset.b; if (!b) return;
    if (b === 'copy') { try { await navigator.clipboard.writeText(ed.value); toast('Copied'); } catch { toast('Copy failed'); } }
    else if (b === 'download') download(fileName(scratch ? '' : '-' + p.id) + '.tex', ed.value);
    else if (b === 'undo') ed.undo(); else if (b === 'redo') ed.redo(); else if (b === 'all') ed.selectAll(); else if (b === 'clear') ed.clear();
    else if (b === 'nums') { const on = !lineNums(); store.pref.set('nums', on ? '1' : '0'); S.cards.forEach(r => { r.ed.setLineNumbers(on); $('[data-b=nums]', r.el).setAttribute('aria-checked', on); }); }
  });
  attachMath(rec);
  ed.onCaret((pos, val) => mini(rec, pos, val));
  $('[data-prev]', el).addEventListener('click', e => jumpFromPreview(p.id, e));
  $('[data-notes]', el).addEventListener('click', e => {
    const x = e.target.closest('[data-x]'); if (x) return dismiss(p.id, x.dataset.x);
    const n = e.target.closest('[data-goto]'); if (n) jumpToAnchor(p.id, n.dataset.goto);
  });
  refreshCard(p.id);
  return el;
}
function attachMath(rec) { if (S.texBase && !rec.ac) rec.ac = attachComplete(rec.ed, { tex: S.texBase }); }

function refreshCard(pid) {
  const rec = S.cards.get(pid), pad = S.pad, p = pad.problems.find(x => x.id === pid); if (!rec || !p) return;
  const { el, ed } = rec, fb = pad.feedback.filter(f => f.problem_id === pid), an = anchorsFor(fb, p.work);
  ed.setAnchors(an.filter(a => a.s >= 0));
  const errs = [], tex = S.tex;
  const prev = $('[data-prev]', el), q = $('[data-q]', el);
  if (tex) {
    prev.innerHTML = p.work.trim() ? render(p.work, { tex, errs, anchors: an }) : '';
    if (q) q.innerHTML = render(p.statement, { tex, wide: true });
  } else { prev.innerHTML = ''; if (q) q.textContent = p.statement; }
  $('[data-errs]', el).textContent = errs[0] || '';
    $('[data-notes]', el).innerHTML = an.map(x => `<div class="note s-${x.sev}"><button class="num" data-goto="${esc(x.id)}" aria-label="Jump to note ${x.n} in your work"><span>${x.n}</span></button><div class="jx-prev">${noteHtml(x.message, tex)}${x.anchor && x.s < 0 ? ' <span class="lost">(text changed)</span>' : ''}</div><button class="x" data-x="${esc(x.id)}" aria-label="Dismiss note ${x.n}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button></div>`).join('');
  const pr = $('#prog'); if (pr) pr.textContent = progressText();
}

// Note text: LaTeX renders; `backticks` show as code.
function noteHtml(msg, tex) { return String(msg || '').split('`').map((s, i) => i % 2 ? `<code>${esc(s)}</code>` : tex ? render(s, { tex }) : esc(s)).join(''); }

function onWork(pid, text) {
  const p = S.pad.problems.find(x => x.id === pid); if (!p || p.work === text) return;
  p.work = text; persist(); if (isRemote()) sync.edited(S.pad, pid); refreshCard(pid);
}
let saveT; function persist() { clearTimeout(saveT); saveT = setTimeout(() => { store.savePad(S.pad); drawRail(); }, 300); }

function dismiss(pid, fid) {
  S.pad.feedback = S.pad.feedback.filter(f => f.id !== fid); store.savePad(S.pad, { touch: false }); refreshCard(pid); drawRail();
  if (isRemote()) transport.dismiss(S.pad.id, [fid]).then(r => { S.pad.version = Math.max(S.pad.version, r?.version || 0); }).catch(() => setStatus('error'));
}
function jumpToAnchor(pid, fid) {
  const rec = S.cards.get(pid), p = S.pad.problems.find(x => x.id === pid), f = S.pad.feedback.find(x => x.id === fid); if (!rec || !f || !f.anchor) return;
  const s = p.work.indexOf(f.anchor); if (s < 0) return; setView(S.view === 'preview' ? 'split' : S.view); rec.ed.select(s, s + f.anchor.length); rec.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function jumpFromPreview(pid, e) {
  const t = e.target.closest('[data-s]'); if (!t) return; const rec = S.cards.get(pid); flash(t);
  if (S.view === 'preview') setView('split'); rec.ed.select(+t.dataset.s, +t.dataset.e);
}
function mini(rec, pos, val) {
  const m = $('[data-mini]', rec.el); if (!S.tex) return;
  const ls = val.lastIndexOf('\n', pos - 1) + 1, le = val.indexOf('\n', pos), line = val.slice(ls, le < 0 ? val.length : le);
  if (!/[$\\]/.test(line)) { m.hidden = true; return; }
  const errs = []; m.innerHTML = render(line, { tex: S.tex, errs }); m.hidden = false;
}
function applyFilter() { S.cards.forEach(r => { r.el.hidden = !(S.filter === 'All' || r.el.dataset.sec === S.filter); }); $('#chips')?.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sec === S.filter)); }
function setView(v) { S.view = v; store.pref.set('view', v); $('.jx').dataset.view = v; $('#seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }

// remote update (AI feedback arrived, problems added, title changed)
function onRemote(pad) {
  store.savePad(pad, { touch: false });
  const same = pad.problems.length === S.cards.size && pad.problems.every(p => S.cards.has(p.id));
  if (!same) { buildMain(); } else pad.problems.forEach(p => { const r = S.cards.get(p.id); if (document.activeElement !== r.ed.el && r.ed.value !== p.work) r.ed.value = p.work; refreshCard(p.id); });
  if (document.activeElement !== $('#title')) $('#title').value = pad.title || '';
  drawRail();
}

// ---------- actions ----------
const go = id => { if (embed) openPad(id); else { location.hash = '#/p/' + id; } };
function create(type) { const pad = store.newPad(type); store.savePad(pad); go(pad.id); if (embed) openPad(pad.id); }
async function sharePad() {
  const pad = S.pad; let url;
  if (!isRemote()) {
    try {
      const r = await transport.create({ type: pad.type, title: pad.title, problems: pad.type === 'scratch' ? [] : pad.problems.map(p => ({ id: p.id, statement: p.statement, points: p.points, section: p.section, work: p.work })), macros: pad.macros });
      if (pad.type === 'scratch') await transport.saveWork(r.id, 'pad', pad.problems[0].work);
      const old = pad.id; pad.id = r.id; pad.version = r.version; store.deletePad(old); store.savePad(pad); store.setLast(pad.id); S.pad = pad; sync.start(pad);
      if (!embed) history.replaceState(null, '', '#/p/' + pad.id); drawRail();
    } catch (e) { return setStatus('error', e.message); }
  }
  url = `${location.origin}${location.pathname}#/p/${S.pad.id}`;
  try { await navigator.clipboard.writeText(url); setStatus('saved'); toast('Link copied'); } catch { prompt?.('Link', url); }
}
function workText() {
  const pad = S.pad; return `JoTeX work: ${pad.title || 'Untitled'}\n` + pad.problems.map(p => `\n## ${p.id}${p.statement ? '\nStatement: ' + p.statement : ''}\nStudent LaTeX:\n${p.work.trim() || '(empty)'}`).join('\n') + '\n';
}
function toTex() {
  const pad = S.pad, body = pad.problems.map(p => (pad.type === 'scratch' ? '' : `\\subsection*{${p.id}${p.section ? ' (' + p.section + ')' : ''}}\n${p.statement}\n\n`) + p.work).join('\n\n');
  return `\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n${pad.macros ? pad.macros + '\n' : ''}\\begin{document}\n${pad.title ? `\\section*{${pad.title}}\n` : ''}${body}\n\\end{document}\n`;
}
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function menu(btn, m) { btn.addEventListener('click', e => { e.stopPropagation(); const open = m.hidden; document.querySelectorAll('.menu').forEach(x => x.hidden = true); document.querySelectorAll('[aria-haspopup]').forEach(b => b.setAttribute('aria-expanded', 'false')); m.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) m.querySelector('button')?.focus(); }); }
menu($('#newBtn'), $('#newMenu')); menu($('#moreBtn'), $('#moreMenu'));
document.addEventListener('click', () => { document.querySelectorAll('.menu').forEach(x => x.hidden = true); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.menu').forEach(x => x.hidden = true); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSwitcher(); } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); } });
$('#newMenu').addEventListener('click', e => { const b = e.target.closest('[data-new]'); if (b) create(b.dataset.new); });
$('#moreMenu').addEventListener('click', e => { const b = e.target.closest('[data-sz]'); if (!b) return; e.stopPropagation(); store.pref.set('fs', String(Math.max(-2, Math.min(5, textSize() + Number(b.dataset.sz))))); applySize(); }, true);
$('#moreMenu').addEventListener('click', async e => {
  const a = e.target.closest('[data-act]')?.dataset.act; if (!a || !S.pad) return;
  if (a === 'share') sharePad(); else if (a === 'copywork') { try { await navigator.clipboard.writeText(workText()); toast('Copied'); } catch { toast('Copy failed'); } }
  else if (a === 'tex') download(fileName('') + '.tex', toTex()); else if (a === 'print') window.print();
  else if (a === 'macros') { $('#macroText').value = S.pad.macros || ''; $('#macros').showModal(); }
  else if (a === 'feedback') openFeedback();
  else if (a === 'theme') { store.pref.set('theme', curTheme() === 'dark' ? 'light' : 'dark'); applyTheme(); }
  else if (a === 'pin') { store.togglePin(S.pad.id); drawRail(); }
  else if (a === 'delete') { const b = e.target; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirm delete'; e.stopPropagation(); return; } if (isRemote()) await transport.remove(S.pad.id).catch(() => {}); store.deletePad(S.pad.id); sync.stop(); S.pad = null; const next = store.listPads()[0]; if (next) go(next.id); else create('scratch'); }
});
$('#macroCancel').onclick = () => $('#macros').close();
$('#macroSave').addEventListener('click', () => { $('#macros').close(); S.pad.macros = $('#macroText').value; S.tex = texFor(S.pad); store.savePad(S.pad); rerender(); if (isRemote()) transport.setMeta(S.pad.id, { macros: S.pad.macros }).catch(() => setStatus('error')); });
let titleT; $('#title').addEventListener('input', e => { S.pad.title = e.target.value; persist(); clearTimeout(titleT); if (isRemote()) titleT = setTimeout(() => transport.setMeta(S.pad.id, { title: S.pad.title }).catch(() => {}), 800); });
$('#check').addEventListener('click', async () => {
  const msg = `Please check my work in JoTeX "${S.pad.title}" (worksheet_id ${S.pad.id}). Read it with get_work, leave anchored feedback with add_feedback, and keep your chat reply to one short line.`;
  try { await sync.flush(); } catch {}
  try { await host.sendMessage(msg); toast('Sent'); }
  catch { try { await navigator.clipboard.writeText(msg); toast('Copied: paste in chat'); } catch { toast('Not sent'); } }
});
$('#seg').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); });
$('#main').addEventListener('click', e => {
  const c = e.target.closest('[data-sec]'); if (c && c.closest('#chips')) { S.filter = c.dataset.sec; applyFilter(); }
  if (e.target.id === 'addProblem') addProblemForm();
});
function addProblemForm() {
  const w = $('.addwrap');
  w.innerHTML = `<form class="addform"><textarea rows="3" placeholder="Problem" aria-label="Problem"></textarea><input placeholder="Section" aria-label="Section"><div class="actions"><button type="button" data-c>Cancel</button><button type="button" class="primary" data-add>Add</button></div></form>`;
  const f = $('form', w); f.querySelector('textarea').focus();
  f.querySelector('[data-c]').onclick = () => { w.innerHTML = '<button id="addProblem" aria-label="Add problem">+</button>'; };
  f.onsubmit = e => e.preventDefault();
  f.querySelector('[data-add]').onclick = () => { if (!f.querySelector('textarea').value.trim()) return f.querySelector('textarea').focus(); const n = S.pad.problems.length + 1; S.pad.problems.push({ id: String(n), statement: f.querySelector('textarea').value.trim(), points: null, section: f.querySelector('input')?.value.trim() || '', work: '' }); store.savePad(S.pad); buildMain(); };
}
$('#list').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (r) go(r.dataset.id); });
$('#search').addEventListener('input', drawRail);
const railOpen = () => { $('.jx').dataset.rail = 'open'; $('#scrim').hidden = false; }, closeRail = () => { $('.jx').dataset.rail = ''; $('#scrim').hidden = true; };
$('#railOpen').onclick = railOpen; $('#railClose').onclick = closeRail; $('#scrim').onclick = closeRail;

// ---------- feedback: a pre-filled GitHub issue ----------
const FB_HINT = { bug: 'What happened?', idea: 'What would help?', other: '' };
const fbKind = () => $('#fbForm').querySelector('input[name=kind]:checked').value;
function fbContext() {
  return { app: VERSION, mode: embed ? 'panel' : 'web', host: embed ? (host.hostInfo?.name || 'unknown') : location.hostname, display: embed ? host.context.displayMode || '' : '',
    pad: S.pad ? S.pad.type : null, width: Math.round(document.documentElement.clientWidth), browser: (navigator.userAgent.match(/(Firefox|Edg|OPR|Chrome|Safari)\/[\d.]+/g) || []).pop() || 'unknown',
    os: navigator.userAgentData?.platform || navigator.platform || '', touch: matchMedia('(pointer: coarse)').matches, errors: recentErrors.slice() };
}
function issueUrl() {
  const k = fbKind(), msg = $('#fbMsg').value.trim(), ctx = $('#fbCtx').checked ? fbContext() : null;
  const title = `[${k}] ${msg.split('\n')[0].slice(0, 70)}`;
  const body = msg + (ctx ? '\n\n<details><summary>System info</summary>\n\n```json\n' + JSON.stringify(ctx, null, 2) + '\n```\n</details>' : '');
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}${k === 'bug' ? '&labels=bug' : k === 'idea' ? '&labels=enhancement' : ''}`;
}
function fbRefresh() {
  $('#fbMsg').placeholder = FB_HINT[fbKind()];
  $('#fbPreview').textContent = $('#fbCtx').checked ? JSON.stringify(fbContext(), null, 2) : '';
  store.pref.set('fbDraft', JSON.stringify({ kind: fbKind(), message: $('#fbMsg').value }));
}
function openFeedback() {
  const f = $('#fbForm'); $('#fbStatus').textContent = '';
  try { const dr = JSON.parse(store.pref.get('fbDraft') || '{}'); $('#fbMsg').value = dr.message || ''; const r = f.querySelector(`input[name=kind][value="${dr.kind || 'bug'}"]`); if (r) r.checked = true; } catch {}
  fbRefresh(); $('#feedback').showModal(); $('#fbMsg').focus();
}
const openExternal = url => embed ? host.openLink(url) : Promise.resolve(window.open(url, '_blank', 'noopener'));
function sendFeedback() {
  if ($('#fbMsg').value.trim().length < 3) { $('#fbStatus').textContent = 'Add a few words'; $('#fbMsg').focus(); return; }
  openExternal(issueUrl()).then(() => { store.pref.set('fbDraft', ''); $('#fbMsg').value = ''; $('#feedback').close(); }).catch(() => { $('#fbStatus').textContent = 'Could not open GitHub'; });
}
$('#fbForm').addEventListener('input', fbRefresh); $('#fbForm').addEventListener('change', fbRefresh);
$('#fbForm').addEventListener('submit', e => e.preventDefault()); // sandboxed hosts may block form submission; never rely on it
$('#fbForm').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendFeedback(); } });
$('#fbSend').addEventListener('click', sendFeedback); $('#fbCancel').onclick = () => $('#feedback').close();

// ---------- LaTeX reference ----------
let refDrawn = false;
function drawRef() {
  const q = $('#refq').value.trim().toLowerCase(), tex = S.texBase;
  $('#refl').innerHTML = REFERENCE.map(([cat, items]) => {
    const rows = items.filter(([s, , w]) => !q || s.toLowerCase().includes(q) || w.includes(q) || cat.toLowerCase().includes(q));
    if (!rows.length) return '';
    return `<h4>${cat}</h4><div class="refg">${rows.map(([s, ins]) => { const errs = []; const g = tex ? tex(s, false, errs) : ''; return `<button class="refi" data-ins="${esc(ins)}" title="${esc(ins.replace('#', ''))}"><span class="g">${errs.length ? '' : g}</span><code>${esc(ins.replace('#', '').replace(/\n\s*/g, ' ').trim())}</code></button>`; }).join('')}</div>`;
  }).join('') || '<p class="muted pad">No match</p>';
  refDrawn = !!tex;
}
function openRef() {
  const d = $('#ref'); if (!refDrawn) drawRef();
  if (matchMedia('(min-width: 900px)').matches) d.show(); else d.showModal();
  $('#refq').focus();
}
function insertSnippet(ed, snip) {
  const s = ed.el.selectionStart, e = ed.el.selectionEnd; snip = mathWrap(ed.value, s, snip); const c = snip.indexOf('#'), text = snip.replace('#', '');
  ed.replaceRange(s, e, text, s + (c < 0 ? text.length : c)); ed.el.focus();
}
$('#refBtn').onclick = () => $('#ref').open ? $('#ref').close() : openRef();
$('#refClose').onclick = () => $('#ref').close();
$('#refq').addEventListener('input', drawRef);
$('#refl').addEventListener('click', async e => {
  const b = e.target.closest('[data-ins]'); if (!b) return;
  const ed = S.lastEd && document.contains(S.lastEd.el) ? S.lastEd : S.cards.values().next().value?.ed;
  if (ed) { if ($('#ref').matches(':modal')) $('#ref').close(); insertSnippet(ed, b.dataset.ins); toast('Inserted'); }
  else { await navigator.clipboard.writeText(b.dataset.ins.replace('#', '')).catch(() => {}); toast('Copied'); }
});

// ---------- theme: the host's theme inside Claude, otherwise dark unless the user picked light ----------
const curTheme = () => store.pref.get('theme') || (embed && host.context.theme) || 'dark';
function textSize() { return Number(store.pref.get('fs')) || 0; }
function applySize() { document.documentElement.style.setProperty('--dz', textSize() + 'px'); if (window.S || typeof S !== 'undefined') S.cards?.forEach(r => r.ed.setLineNumbers(lineNums())); }
function applyTheme() { const t = curTheme(); document.documentElement.style.colorScheme = t; document.documentElement.dataset.theme = t; $('#moreMenu [data-act=theme]').textContent = t === 'dark' ? 'Light theme' : 'Dark theme'; }

// ---------- small helpers ----------
let toastT; function toast(msg) { const el = $('#status'); el.textContent = msg; el.dataset.s = ''; clearTimeout(toastT); toastT = setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 1600); }
function lineNums() { return store.pref.get('nums') !== '0'; }
function fileName(suffix) { return ((S.pad?.title || 'jotex').replace(/[^\w-]+/g, '_') || 'jotex') + suffix; }
function saveNow() { clearTimeout(saveT); if (!S.pad) return; store.savePad(S.pad); drawRail(); if (isRemote()) sync.flush(); else toast('Saved'); }

// ---------- switcher (Ctrl/Cmd+K) ----------
function openSwitcher() {
  const d = $('#switcher'), q = $('#swq'); q.value = ''; let idx = 0, rows = [];
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    rows = store.listPads().filter(e => !t || (e.title || '').toLowerCase().includes(t)).slice(0, 12).map(e => ({ id: e.id, html: padRow(e, false) }));
    Object.keys(store.TYPES).forEach(k => { if (!t || store.TYPES[k].label.toLowerCase().includes(t) || 'new'.startsWith(t)) rows.push({ type: k, html: `<button class="row"><span class="ic t-${k}">${ICON[k]}</span><span class="tt">New ${store.TYPES[k].label.toLowerCase()}</span></button>` }); });
    idx = Math.min(idx, rows.length - 1); $('#swl').innerHTML = rows.map((r, i) => `<div data-i="${i}" role="option" aria-selected="${i === idx}">${r.html}</div>`).join('');
  };
  const pick = i => { const r = rows[i]; if (!r) return; d.close(); r.type ? create(r.type) : go(r.id); };
  q.oninput = () => { idx = 0; draw(); };
  q.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(idx + 1, rows.length - 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(idx - 1, 0); draw(); } else if (e.key === 'Enter') { e.preventDefault(); pick(idx); } };
  $('#swl').onclick = e => { const r = e.target.closest('[data-i]'); if (r) pick(+r.dataset.i); };
  draw(); d.showModal(); q.focus();
}

// ---------- routing ----------
async function route() {
  const h = location.hash;
  const m = h.match(/^#\/p\/([\w-]+)/), w = h.match(/^#\/w\/(.+)$/), n = h.match(/^#\/new\/(\w+)/);
  if (m) return openPad(m[1], { push: false });
  const j = h.match(/^#\/j\/(.+)$/);
  if (w || j) {
    try {
      const raw = w ? decodeURIComponent(escape(atob(w[1].replace(/-/g, '+').replace(/_/g, '/')))) : decodeURIComponent(j[1]);
      const key = 'l_i' + [...raw].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7).toString(16);
      if (!store.loadPad(key)) { const o = JSON.parse(raw), pad = store.newPad('problemset', o.title || 'Worksheet', o.problems || []); pad.id = key; pad.macros = o.macros || ''; store.savePad(pad); }
      return openPad(key);
    } catch { banner('Invalid link'); }
  }
  if (n && store.TYPES[n[1]]) return create(n[1]);
  const q = new URLSearchParams(location.search).get('src');
  if (q) { try { const o = await (await fetch(q)).json(); const pad = store.newPad('problemset', o.title || 'Worksheet', o.problems || []); store.savePad(pad); history.replaceState(null, '', location.pathname); return go(pad.id); } catch { /* ignore */ } }
  const last = store.lastOpened(); if (last && store.loadPad(last)) return openPad(last, { push: false });
  const first = store.listPads()[0]; if (first) return openPad(first.id); create('scratch');
}

// ---------- boot ----------
function applyHostContext(c) {
  const r = document.documentElement;
  applyTheme();
  for (const [k, v] of Object.entries(c.styles?.variables || {})) if (v) r.style.setProperty(k, v);
  if (c.styles?.css?.fonts) { let s = $('#hostfonts'); if (!s) { s = document.createElement('style'); s.id = 'hostfonts'; document.head.appendChild(s); } s.textContent = c.styles.css.fonts; }
  const si = c.safeAreaInsets; if (si) r.style.setProperty('--safe-b', (si.bottom || 0) + 'px');
}
function sizeInline() { if (!embed || host.context.displayMode !== 'inline') return; requestAnimationFrame(() => { const m = $('#main'), b = $('.banner'); host.size(document.documentElement.clientWidth, Math.ceil(m.getBoundingClientRect().height + (b && !b.hidden ? b.offsetHeight : 0))); }); }

applyTheme(); applySize();
loadMathJax().then(tex => { S.texBase = tex; if ($('#ref').open) drawRef(); else refDrawn = false; if (S.pad) { S.tex = texFor(S.pad); S.cards.forEach((r, id) => { attachMath(r); refreshCard(id); }); } }).catch(() => banner('Could not load the math renderer. Previews are unavailable.'));
window.addEventListener('hashchange', () => { if (!embed) route(); });
if (embed) {
  document.documentElement.dataset.embed = '1';
  host.on('context', c => { applyHostContext(c); document.documentElement.dataset.mode = c.displayMode || ''; if (S.pad) buildMain(); });
  host.on('tool-result', r => { const id = r?.structuredContent?.padId; if (id) openPad(id); });
  host.init().then(() => { drawRail(); if (!S.pad) { const l = store.lastOpened(); if (l && store.loadPad(l)) openPad(l); else $('#main').innerHTML = '<p class="muted pad">No pad open</p>'; } }).catch(() => { $('#main').innerHTML = '<p class="pad muted">Not connected</p>'; });
} else route();
drawRail();
window.__jotex = { S, store, openPad, create };
