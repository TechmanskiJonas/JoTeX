import { createEditor } from '../editor/editor.js';
import { attachComplete } from '../editor/complete.js';
import { render, anchorsFor } from '../render/render.js';
import { loadMathJax } from '../render/mathjax.js';
import { esc } from '../editor/highlight.js';
import * as store from './store.js';
import { createHost } from './host.js';

const embed = document.body.dataset.embed === '1';
const VERSION = '0.2.0', REPO = 'https://github.com/TechmanskiJonas/JoTeX';
const recentErrors = []; // last few script errors, offered (opt-in) with feedback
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
    <div class="rail-new"><button class="primary" id="newBtn" aria-haspopup="menu" aria-expanded="false">+ New</button>
      <div class="menu" id="newMenu" role="menu" hidden>${Object.entries(store.TYPES).map(([k, v]) => `<button role="menuitem" data-new="${k}">${ICON[k]}<span><b>${v.label}</b><small>${v.hint}</small></span></button>`).join('')}</div></div>
    <input class="search" id="search" type="search" placeholder="Search pads" aria-label="Search pads">
    <nav id="list" class="list"></nav>
    <div class="rail-foot"><span><kbd>Ctrl</kbd>+<kbd>K</kbd> switch</span><button class="link" id="railFeedback">Feedback</button></div>
  </aside>
  <div class="scrim" id="scrim" hidden></div>
  <div class="col">
    <header class="bar">
      <button class="icon" id="railOpen" aria-label="Open menu"><svg viewBox="0 0 16 16"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
      <input class="title" id="title" aria-label="Pad title" placeholder="Untitled" maxlength="200">
      <span class="status" id="status" role="status" aria-live="polite"></span>
      <div class="seg" id="seg" role="group" aria-label="View">${['write', 'preview', 'split'].map(v => `<button data-v="${v}" aria-pressed="${S.view === v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
      <button class="primary" id="check" hidden>Check my work</button>
      <div class="more"><button class="icon" id="moreBtn" aria-label="More actions" aria-haspopup="menu" aria-expanded="false">⋯</button>
        <div class="menu right" id="moreMenu" role="menu" hidden>
          <button role="menuitem" data-act="share">Copy share link</button>
          <button role="menuitem" data-act="copywork">Copy my work as text</button>
          <button role="menuitem" data-act="tex">Download .tex</button>
          <button role="menuitem" data-act="print">Print / save PDF</button>
          <button role="menuitem" data-act="macros">Macros…</button>
          <button role="menuitem" data-act="pin">Pin to top</button>
          <button role="menuitem" data-act="feedback">Send feedback…</button>
          <button role="menuitem" data-act="delete" class="danger">Delete pad</button>
        </div></div>
    </header>
    <div class="banner" id="banner" hidden></div>
    <main id="main" tabindex="-1"></main>
  </div>
</div>
<dialog id="switcher" aria-label="Switch pad"><input id="swq" type="search" placeholder="Jump to a pad, or type to create…" aria-label="Switch pad"><div id="swl" class="list" role="listbox"></div></dialog>
<dialog id="feedback" aria-labelledby="fbh"><form id="fbForm" novalidate>
  <h3 id="fbh">Send feedback</h3>
  <p class="muted">Goes straight to the developer. Bugs, ideas, anything that got in your way.</p>
  <div class="kinds" role="radiogroup" aria-label="Feedback type">${[['bug', 'Bug'], ['idea', 'Idea'], ['other', 'Other']].map(([v, l], i) => `<label><input type="radio" name="kind" value="${v}" ${i ? '' : 'checked'}><span>${l}</span></label>`).join('')}</div>
  <label class="fld"><span id="fbMsgLabel">What happened?</span><textarea id="fbMsg" rows="5" maxlength="4000" required aria-describedby="fbCount"></textarea><small id="fbCount" class="muted">0 / 4000</small></label>
  <label class="fld"><span>Email <span class="muted">(optional, only if you want a reply)</span></span><input id="fbEmail" type="email" autocomplete="email" maxlength="200" inputmode="email"></label>
  <label class="check"><input type="checkbox" id="fbCtx" checked><span>Include technical details</span></label>
  <details class="fbd"><summary>See exactly what is sent</summary><pre id="fbPreview"></pre></details>
  <label class="check"><input type="checkbox" id="fbPad"><span>Attach this pad's LaTeX <span class="muted">(helps with editor bugs)</span></span></label>
  <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
  <p id="fbStatus" class="fbstatus" role="status" aria-live="polite"></p>
  <div class="actions"><button type="button" id="fbIssue" class="ghost" hidden>Open a GitHub issue instead</button><span class="sp"></span><button type="button" id="fbCancel">Cancel</button><button type="button" class="primary" id="fbSend">Send</button></div>
  <p class="muted small">Stored privately for up to a year and read only by the developer. <a href="${REPO}/blob/main/PRIVACY.md" target="_blank" rel="noopener" id="fbPrivacy">Privacy</a></p>
</form><div id="fbDone" class="fbdone" hidden><h3>Thanks, it's sent.</h3><p class="muted">Every message gets read. <span id="fbDoneReply"></span></p><div class="actions"><button class="primary" id="fbClose">Close</button></div></div></dialog>
<dialog id="macros" aria-label="Macros"><form><h3>Macros</h3><p class="muted">One \\newcommand per line. They apply to every equation in this pad.</p><textarea id="macroText" rows="6" spellcheck="false" placeholder="\\newcommand{\\R}{\\mathbb{R}}"></textarea><div class="actions"><button type="button" id="macroCancel">Cancel</button><button type="button" class="primary" id="macroSave">Save</button></div></form></dialog>`;

// ---------- helpers ----------
const rel = t => { const d = (Date.now() - t) / 86400000; return d < 1 ? 'Today' : d < 7 ? 'This week' : 'Older'; };
const sevRank = { error: 3, warn: 2, note: 1, ok: 0 };
const setStatus = (s, msg) => { S.status = s; const el = $('#status'); el.dataset.s = s; el.textContent = { saving: 'Saving…', saved: 'Saved', dirty: 'Unsaved', error: msg || 'Offline, retrying', gone: '', '': '' }[s] ?? ''; if (s === 'gone') banner(msg); };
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
  $('#list').innerHTML = html || '<p class="muted pad">No pads yet. Create one with + New.</p>';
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
  if (!pad) { $('#main').innerHTML = '<p class="pad">Pad not found.</p>'; return; }
  if (!store.TYPES[pad.type]) pad.type = 'problemset';
  sync.stop(); S.pad = pad; S.filter = 'All'; store.setLast(id);
  if (push && location.hash !== '#/p/' + id && !embed) history.replaceState(null, '', '#/p/' + id);
  S.tex = texFor(pad); setStatus(''); buildMain(); drawRail(); $('#title').value = pad.title || '';
  $('#check').hidden = !(embed && isRemote()); $('#moreMenu [data-act=share]').textContent = isRemote() ? 'Copy share link' : 'Copy share link (uploads this pad)';
  $('#moreMenu [data-act=pin]').textContent = store.listPads().find(x => x.id === id)?.pinned ? 'Unpin' : 'Pin to top';
  if (isRemote()) sync.start(pad);
  if (embed) host.updateModelContext(`JoTeX pad open in the panel: "${pad.title}" (worksheet_id ${pad.id}, ${pad.type}). Use get_work to read the student's LaTeX.`);
  closeRail();
}

function progressText() {
  const p = S.pad; if (p.type === 'scratch') return '';
  const n = p.problems.filter(x => x.work.trim()).length;
  return `${n} of ${p.problems.length} answered${p.feedback.length ? ` · ${p.feedback.length} note${p.feedback.length > 1 ? 's' : ''}` : ''}`;
}

function buildMain() {
  const pad = S.pad, main = $('#main'); S.cards.clear();
  if (compact()) { main.innerHTML = `<div class="compactcard"><div><b>${esc(pad.title)}</b><div class="muted">${esc(progressText() || TYPE_LABEL(pad))}</div></div><button class="primary" id="openPanel">Open</button></div>`; $('#openPanel').onclick = () => host.requestDisplayMode('fullscreen').catch(() => {}); sizeInline(); return; }
  const sections = [...new Set(pad.problems.map(p => p.section).filter(Boolean))];
  main.innerHTML = `<div class="padhead">${pad.type !== 'scratch' ? `<span class="prog" id="prog">${esc(progressText())}</span>` : ''}${sections.length ? `<div class="chips" id="chips">${['All', ...sections].map(s => `<button data-sec="${esc(s)}" aria-pressed="${s === S.filter}">${esc(s)}</button>`).join('')}</div>` : ''}</div><div class="cards t-${pad.type}" id="cards"></div>${pad.type !== 'scratch' && !isRemote() ? '<div class="addwrap"><button id="addProblem">+ Add problem</button></div>' : ''}`;
  const host_ = $('#cards'); pad.problems.forEach(p => host_.appendChild(buildCard(p))); applyFilter();
  main.scrollTop = 0;
}
const TYPE_LABEL = p => (store.TYPES[p.type] || store.TYPES.problemset).label;
const compact = () => embed && host.context.displayMode === 'inline';

function buildCard(p) {
  const pad = S.pad, el = document.createElement('article'); el.className = 'card'; el.dataset.id = p.id; el.dataset.sec = p.section || '';
  const scratch = pad.type === 'scratch';
  el.innerHTML = `${scratch ? '' : `<div class="chead"><h2>${esc(p.id)}</h2><span class="meta">${esc(p.section || '')}${p.points != null ? ` · ${p.points} pts` : ''}</span><span class="chip" data-chip></span></div><div class="q" data-q></div>`}
  <div class="panes"><div class="pane w"><div class="ed" data-ed></div><div class="mini" data-mini hidden></div></div><div class="pane p"><div class="jx-prev" data-prev aria-label="Preview of ${esc(p.id)}"></div><div class="errs" data-errs></div></div></div>
  <div class="notes" data-notes></div>`;
  let raf = 0;
  const ed = createEditor($('[data-ed]', el), { onChange: v => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => onWork(p.id, v)); }, value: p.work, label: scratch ? 'LaTeX' : `Your work for ${p.id}`, placeholder: scratch ? 'Write LaTeX here. $x^2$ for inline, \\[ … \\] for display.' : 'Write your answer in LaTeX' });
  const ac = { current: null };
  const rec = { el, ed, mjReady: false }; S.cards.set(p.id, rec);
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
  $('[data-errs]', el).textContent = errs.length ? 'Check: ' + errs[0] : '';
  const top = fb.reduce((m, f) => Math.max(m, sevRank[f.severity] ?? 1), -1), chip = $('[data-chip]', el);
  if (chip) { const nn = fb.filter(f => f.severity !== 'ok').length; chip.className = 'chip ' + (nn ? 's-' + (top >= 3 ? 'error' : top === 2 ? 'warn' : 'note') : fb.length ? 's-ok' : ''); chip.textContent = nn ? `${nn} note${nn > 1 ? 's' : ''}` : fb.length ? 'Looks good' : p.work.trim() ? 'Working' : 'Blank'; }
  $('[data-notes]', el).innerHTML = an.map(x => `<div class="note s-${x.sev}"><button class="num" data-goto="${esc(x.id)}" aria-label="Jump to note ${x.n} in your work">${x.n}</button><div class="jx-prev">${tex ? render(String(x.message || ''), { tex }) : esc(x.message)}${x.anchor && x.s < 0 ? ' <span class="lost">(marked text no longer found)</span>' : ''}</div><button class="x" data-x="${esc(x.id)}" aria-label="Dismiss note ${x.n}">✕</button></div>`).join('');
  const pr = $('#prog'); if (pr) pr.textContent = progressText();
}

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
  try { await navigator.clipboard.writeText(url); setStatus('saved'); $('#status').textContent = 'Link copied'; } catch { prompt?.('Copy this link', url); }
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
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.menu').forEach(x => x.hidden = true); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSwitcher(); } });
$('#newMenu').addEventListener('click', e => { const b = e.target.closest('[data-new]'); if (b) create(b.dataset.new); });
$('#moreMenu').addEventListener('click', async e => {
  const a = e.target.closest('[data-act]')?.dataset.act; if (!a || !S.pad) return;
  if (a === 'share') sharePad(); else if (a === 'copywork') { try { await navigator.clipboard.writeText(workText()); $('#status').textContent = 'Work copied'; } catch { $('#status').textContent = 'Copy failed'; } }
  else if (a === 'tex') download((S.pad.title || 'jotex').replace(/[^\w-]+/g, '_') + '.tex', toTex()); else if (a === 'print') window.print();
  else if (a === 'macros') { $('#macroText').value = S.pad.macros || ''; $('#macros').showModal(); }
  else if (a === 'feedback') openFeedback();
  else if (a === 'pin') { store.togglePin(S.pad.id); drawRail(); }
  else if (a === 'delete') { const b = e.target; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click again to delete'; e.stopPropagation(); return; } if (isRemote()) await transport.remove(S.pad.id).catch(() => {}); store.deletePad(S.pad.id); sync.stop(); S.pad = null; const next = store.listPads()[0]; if (next) go(next.id); else create('scratch'); }
});
$('#macroCancel').onclick = () => $('#macros').close();
$('#macroSave').addEventListener('click', () => { $('#macros').close(); S.pad.macros = $('#macroText').value; S.tex = texFor(S.pad); store.savePad(S.pad); rerender(); if (isRemote()) transport.setMeta(S.pad.id, { macros: S.pad.macros }).catch(() => setStatus('error')); });
let titleT; $('#title').addEventListener('input', e => { S.pad.title = e.target.value; persist(); clearTimeout(titleT); if (isRemote()) titleT = setTimeout(() => transport.setMeta(S.pad.id, { title: S.pad.title }).catch(() => {}), 800); });
$('#check').addEventListener('click', async () => { try { await host.sendMessage(`I'm ready: please check my work in the JoTeX worksheet "${S.pad.title}" (worksheet_id ${S.pad.id}). Read it with get_work, leave anchored feedback with add_feedback, and keep your chat reply to one short line.`); $('#status').textContent = 'Asked Claude to check'; } catch { $('#status').textContent = 'Could not send'; } });
$('#seg').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); });
$('#main').addEventListener('click', e => {
  const c = e.target.closest('[data-sec]'); if (c && c.closest('#chips')) { S.filter = c.dataset.sec; applyFilter(); }
  if (e.target.id === 'addProblem') addProblemForm();
});
function addProblemForm() {
  const w = $('.addwrap');
  w.innerHTML = `<form class="addform"><label>Problem statement<textarea rows="3" placeholder="Solve $x^2-5x+6=0$" required></textarea></label><label>Section (optional)<input></label><div class="actions"><button type="button" data-c>Cancel</button><button type="button" class="primary" data-add>Add</button></div></form>`;
  const f = $('form', w); f.querySelector('textarea').focus();
  f.querySelector('[data-c]').onclick = () => { w.innerHTML = '<button id="addProblem">+ Add problem</button>'; };
  f.onsubmit = e => e.preventDefault();
  f.querySelector('[data-add]').onclick = () => { if (!f.querySelector('textarea').value.trim()) return f.querySelector('textarea').focus(); const n = S.pad.problems.length + 1; S.pad.problems.push({ id: String(n), statement: f.querySelector('textarea').value.trim(), points: null, section: f.querySelector('input')?.value.trim() || '', work: '' }); store.savePad(S.pad); buildMain(); };
}
$('#list').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (r) go(r.dataset.id); });
$('#search').addEventListener('input', drawRail);
const railOpen = () => { $('.jx').dataset.rail = 'open'; $('#scrim').hidden = false; }, closeRail = () => { $('.jx').dataset.rail = ''; $('#scrim').hidden = true; };
$('#railOpen').onclick = railOpen; $('#railClose').onclick = closeRail; $('#scrim').onclick = closeRail;

// ---------- feedback ----------
const FB_HINT = { bug: ['What happened?', 'What did you do, what did you expect, and what happened instead?'], idea: ['What would make JoTeX better?', 'Describe the feature or change, and what it would help you do.'], other: ['Your feedback', 'Anything on your mind.'] };
const fbKind = () => $('#fbForm').querySelector('input[name=kind]:checked').value;
function fbContext() {
  return { app: VERSION, mode: embed ? 'panel' : 'web', host: embed ? (host.hostInfo?.name || 'unknown') : location.hostname, display: embed ? host.context.displayMode || '' : '',
    pad: S.pad ? S.pad.type : null, shared: S.pad ? isRemote() : null, width: Math.round(document.documentElement.clientWidth), lang: navigator.language,
    browser: (navigator.userAgent.match(/(Firefox|Edg|OPR|Chrome|Safari)\/[\d.]+/g) || []).pop() || 'unknown', os: (navigator.userAgentData?.platform || navigator.platform || ''), touch: matchMedia('(pointer: coarse)').matches, errors: recentErrors.slice() };
}
function fbPayload() {
  return { kind: fbKind(), message: $('#fbMsg').value.trim(), email: $('#fbEmail').value.trim(), context: $('#fbCtx').checked ? fbContext() : undefined, pad: $('#fbPad').checked && S.pad ? workText() : undefined, website: $('#fbForm').website.value, source: embed ? 'panel' : 'web' };
}
function fbRefresh() {
  const k = fbKind(), m = $('#fbMsg'); $('#fbMsgLabel').textContent = FB_HINT[k][0]; m.placeholder = FB_HINT[k][1];
  $('#fbCount').textContent = `${m.value.length} / 4000`;
  const p = fbPayload(); delete p.website; delete p.source; if (p.pad) p.pad = p.pad.slice(0, 300) + (p.pad.length > 300 ? '…' : '');
  $('#fbPreview').textContent = JSON.stringify(p, null, 2);
  store.pref.set('fbDraft', JSON.stringify({ kind: k, message: m.value, email: $('#fbEmail').value }));
}
function openFeedback() {
  const d = $('#feedback'), f = $('#fbForm'); f.hidden = false; $('#fbDone').hidden = true; $('#fbStatus').textContent = ''; $('#fbIssue').hidden = true; $('#fbSend').disabled = false;
  try { const dr = JSON.parse(store.pref.get('fbDraft') || '{}'); $('#fbMsg').value = dr.message || ''; $('#fbEmail').value = dr.email || ''; const r = f.querySelector(`input[name=kind][value="${dr.kind || 'bug'}"]`); if (r) r.checked = true; } catch {}
  $('#fbPad').disabled = !S.pad; fbRefresh(); d.showModal(); $('#fbMsg').focus();
}
function issueUrl() {
  const p = fbPayload(), title = `[${p.kind}] ${p.message.split('\n')[0].slice(0, 70)}`;
  const body = `${p.message}\n\n${p.context ? '<details><summary>Technical details</summary>\n\n```json\n' + JSON.stringify(p.context, null, 2) + '\n```\n</details>' : ''}`;
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 6000))}&labels=${p.kind === 'bug' ? 'bug' : p.kind === 'idea' ? 'enhancement' : ''}`;
}
const openExternal = url => embed ? host.openLink(url).catch(() => {}) : window.open(url, '_blank', 'noopener');
$('#fbForm').addEventListener('input', fbRefresh); $('#fbForm').addEventListener('change', fbRefresh);
$('#fbForm').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendFeedback(); } });
$('#fbForm').addEventListener('submit', e => e.preventDefault()); // sandboxed hosts may block form submission entirely; never rely on it
$('#fbSend').addEventListener('click', () => sendFeedback());
$('#fbCancel').onclick = () => $('#feedback').close(); $('#fbClose').onclick = () => $('#feedback').close();
$('#fbIssue').onclick = () => openExternal(issueUrl());
$('#fbPrivacy').addEventListener('click', e => { if (embed) { e.preventDefault(); openExternal(e.currentTarget.href); } });
$('#railFeedback').onclick = () => openFeedback();
async function sendFeedback() {
  if ($('#fbSend').disabled) return;
  const p = fbPayload(), st = $('#fbStatus'); st.dataset.s = '';
  if (p.message.length < 3) { st.dataset.s = 'error'; st.textContent = 'Please write a few words first.'; $('#fbMsg').focus(); return; }
  if (p.email && !$('#fbEmail').checkValidity()) { st.dataset.s = 'error'; st.textContent = 'That email address does not look right. Leave it empty to stay anonymous.'; $('#fbEmail').focus(); return; }
  $('#fbSend').disabled = true; st.textContent = 'Sending…';
  try {
    await transport.feedback(p); store.pref.set('fbDraft', '');
    $('#fbForm').hidden = true; $('#fbDone').hidden = false; $('#fbDoneReply').textContent = p.email ? 'You may get a reply by email.' : ''; $('#fbClose').focus();
    $('#fbMsg').value = ''; $('#fbEmail').value = ''; $('#fbPad').checked = false;
  } catch (err) {
    st.dataset.s = 'error'; st.textContent = `Could not send: ${err.message} Your text is kept, so you can retry.`; $('#fbSend').disabled = false; $('#fbIssue').hidden = false;
  }
}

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
    } catch { banner('That worksheet link could not be read.'); }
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
  if (c.theme) r.style.colorScheme = c.theme;
  for (const [k, v] of Object.entries(c.styles?.variables || {})) if (v) r.style.setProperty(k, v);
  if (c.styles?.css?.fonts) { let s = $('#hostfonts'); if (!s) { s = document.createElement('style'); s.id = 'hostfonts'; document.head.appendChild(s); } s.textContent = c.styles.css.fonts; }
  const si = c.safeAreaInsets; if (si) r.style.setProperty('--safe-b', (si.bottom || 0) + 'px');
}
function sizeInline() { if (!embed || host.context.displayMode !== 'inline') return; requestAnimationFrame(() => host.size(document.documentElement.scrollWidth, document.documentElement.scrollHeight)); }

loadMathJax().then(tex => { S.texBase = tex; if (S.pad) { S.tex = texFor(S.pad); S.cards.forEach((r, id) => { attachMath(r); refreshCard(id); }); } }).catch(() => banner('Could not load the math renderer. Previews are unavailable.'));
window.addEventListener('hashchange', () => { if (!embed) route(); });
if (embed) {
  document.documentElement.dataset.embed = '1';
  host.on('context', c => { applyHostContext(c); document.documentElement.dataset.mode = c.displayMode || ''; if (S.pad) buildMain(); });
  host.on('tool-result', r => { const id = r?.structuredContent?.padId; if (id) openPad(id); });
  host.init().then(() => { drawRail(); if (!S.pad) { const l = store.lastOpened(); if (l && store.loadPad(l)) openPad(l); else $('#main').innerHTML = '<p class="muted pad">Ask Claude to open a scratchpad or make a worksheet, or create a pad with + New.</p>'; } }).catch(() => { $('#main').innerHTML = '<p class="pad">Could not connect to the host.</p>'; });
} else route();
drawRail();
window.__jotex = { S, store, openPad, create };
