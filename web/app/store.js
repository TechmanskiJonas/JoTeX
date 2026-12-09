// Library + persistence. Local pads (ids "l_...") live in localStorage; remote pads (32-hex ids) are cached
// locally and synced with the server. Falls back to memory when storage is blocked (sandboxed iframes).
const mem = new Map();
const LS = {
  get(k) { try { const v = localStorage.getItem(k); return v === null ? (mem.get(k) ?? null) : v; } catch { return mem.get(k) ?? null; } },
  set(k, v) { mem.set(k, v); try { localStorage.setItem(k, v); } catch {} },
  del(k) { mem.delete(k); try { localStorage.removeItem(k); } catch {} },
};
export const isRemoteId = id => /^[0-9a-f]{32}$/.test(id);
const rid = () => 'l_' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
const readIdx = () => { try { return JSON.parse(LS.get('jotex:index') || '[]') || []; } catch { return []; } };
const writeIdx = a => LS.set('jotex:index', JSON.stringify(a));

export const TYPES = {
  scratch: { label: 'Scratchpad', hint: 'Blank LaTeX with live preview' },
  problemset: { label: 'Problem set', hint: 'Problems with a pad each' },
};

export function listPads() {
  return readIdx().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
}
export function loadPad(id) { try { const t = LS.get('jotex:pad:' + id); return t ? JSON.parse(t) : null; } catch { return null; } }
export function savePad(pad, { touch = true } = {}) {
  if (touch) pad.updated = Date.now();
  LS.set('jotex:pad:' + pad.id, JSON.stringify(pad));
  const idx = readIdx(), i = idx.findIndex(x => x.id === pad.id);
  const e = { id: pad.id, type: pad.type, title: pad.title, updated: pad.updated, remote: isRemoteId(pad.id), pinned: i >= 0 ? idx[i].pinned : false, notes: (pad.feedback || []).length };
  if (i >= 0) idx[i] = e; else idx.push(e);
  writeIdx(idx);
}
export function deletePad(id) { LS.del('jotex:pad:' + id); writeIdx(readIdx().filter(x => x.id !== id)); if (LS.get('jotex:last') === id) LS.del('jotex:last'); }
export function togglePin(id) { const idx = readIdx(), e = idx.find(x => x.id === id); if (e) { e.pinned = !e.pinned; writeIdx(idx); } }
export const lastOpened = () => LS.get('jotex:last');
export const setLast = id => LS.set('jotex:last', id);
export const pref = { get: k => LS.get('jotex:pref:' + k), set: (k, v) => LS.set('jotex:pref:' + k, v) };

export function newPad(type = 'scratch', title = '', problems = []) {
  const now = Date.now();
  const pad = { id: rid(), type, title: title || TYPES[type].label, macros: '', problems: [], feedback: [], version: 0, created: now, updated: now };
  if (type === 'scratch') pad.problems.push({ id: 'pad', statement: '', points: null, section: '', work: '' });
  else if (problems.length) problems.forEach(p => pad.problems.push({ id: String(p.id || 'P' + (pad.problems.length + 1)), statement: p.statement || '', points: p.points ?? null, section: p.section || '', work: p.work || '' }));
  else pad.problems.push({ id: 'P1', statement: '', points: null, section: '', work: '' });
  return pad;
}

// ---- transports: the same operations over HTTP (standalone web app) or MCP tool calls (inside Claude) ----
export const httpTransport = base => {
  const j = async (path, init) => {
    const r = await fetch(base + path, init);
    if (r.status === 404 && path.startsWith('/api/feedback')) throw new Error('Feedback service unavailable.');
    if (r.status === 404) throw Object.assign(new Error('This pad was not found. It may have expired (pads are deleted 30 days after last use).'), { gone: true });
    if (r.status === 429) throw new Error('Too many requests, retrying shortly.');
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Server error ' + r.status);
    return r.json();
  };
  const body = o => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  return {
    get: async (id, since) => { const r = await j(`/api/pads/${id}` + (since ? `?since=${since}` : '')); return r.unchanged ? null : r; },
    saveWork: async (id, pid, text) => (await j(`/api/pads/${id}/work/${encodeURIComponent(pid)}`, body({ text }))).version,
    dismiss: (id, ids) => j(`/api/pads/${id}/feedback`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) }),
    setMeta: (id, meta) => j(`/api/pads/${id}`, body(meta)),
    create: (o) => j('/api/pads', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }),
    remove: id => j(`/api/pads/${id}`, { method: 'DELETE' }),
    feedback: o => j('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }),
  };
};
export const hostTransport = host => {
  const t = async (name, args) => { const r = await host.callTool(name, args); if (r.isError) throw Object.assign(new Error(r.content?.[0]?.text || 'Error'), { gone: /not found/.test(r.content?.[0]?.text || '') }); return r.structuredContent || {}; };
  return {
    get: async (id, since) => (await t('jotex_get', { worksheet_id: id, since })).pad || null,
    saveWork: async (id, pid, text) => (await t('jotex_save_work', { worksheet_id: id, problem_id: pid, text })).version,
    dismiss: (id, ids) => t('jotex_dismiss', { worksheet_id: id, ids }),
    setMeta: (id, meta) => t('jotex_set_meta', { worksheet_id: id, ...meta }),
    create: async o => (await t('jotex_create', { type: o.type, title: o.title })).pad,
    remove: async () => { throw new Error('Delete from the standalone app'); },
    feedback: o => t('jotex_feedback', o),
  };
};

// ---- remote sync: debounced saves, adaptive polling for AI feedback ----
export function createSync(getTransport, { onChange, onStatus }) {
  const dirty = new Map(); // padId -> Set(problem ids)
  const timers = new Map(); let pollT = null, pollMs = 3000, current = null;
  const flush = async (pad, pid) => {
    onStatus('saving');
    try { const v = await getTransport().saveWork(pad.id, pid, pad.problems.find(p => p.id === pid).work); pad.version = Math.max(pad.version, v || 0); dirty.get(pad.id)?.delete(pid); onStatus('saved'); }
    catch (e) { onStatus(e.gone ? 'gone' : 'error', e.message); }
  };
  const merge = (pad, remote) => {
    const d = dirty.get(pad.id) || new Set();
    for (const rp of remote.problems) {
      const lp = pad.problems.find(p => p.id === rp.id);
      if (!lp) pad.problems.push(rp); else { Object.assign(lp, { statement: rp.statement, points: rp.points, section: rp.section }); if (!d.has(rp.id)) lp.work = rp.work; }
    }
    pad.feedback = remote.feedback; pad.title = remote.title; pad.macros = remote.macros; pad.version = remote.version;
  };
  const tick = async () => {
    clearTimeout(pollT); if (!current) return;
    if (!document.hidden) {
      try { const r = await getTransport().get(current.id, current.version); if (r) { merge(current, r); onChange(current); pollMs = 3000; } else pollMs = Math.min(pollMs * 1.5, 30000); }
      catch (e) { if (e.gone) { onStatus('gone', e.message); return; } pollMs = Math.min(pollMs * 2, 60000); }
    }
    pollT = setTimeout(tick, pollMs);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && current) { pollMs = 3000; tick(); } });
  return {
    edited(pad, pid) { if (!dirty.has(pad.id)) dirty.set(pad.id, new Set()); dirty.get(pad.id).add(pid); pollMs = 3000; clearTimeout(timers.get(pad.id + pid)); onStatus('dirty'); timers.set(pad.id + pid, setTimeout(() => flush(pad, pid), 800)); },
    start(pad) { current = pad; pollMs = 3000; clearTimeout(pollT); pollT = setTimeout(tick, 600); },
    stop() { current = null; clearTimeout(pollT); },
    now: () => tick(),
  };
}
