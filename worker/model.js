// Pad data model + operations. Pure functions over a `store` ({ load, save, remove }) so they run in a
// Durable Object, in tests, and anywhere else. A "pad" is the single document type: scratch or problemset.

export const LIMITS = {
  title: 200, problems: 100, statement: 8000, work: 30000, section: 80, anchor: 2000, message: 4000,
  feedback: 400, macros: 4000, writesPerMinute: 120, ttlDays: 30,
};
export const TYPES = ['scratch', 'problemset'];
export const SEVERITIES = ['error', 'warn', 'note', 'ok'];
export class PadError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
export const newPadId = () => hex(16); // 128 bits
const str = (v, max, name, { required = false } = {}) => {
  if (v == null || v === '') { if (required) throw new PadError(`${name} is required`); return ''; }
  if (typeof v !== 'string') throw new PadError(`${name} must be a string`);
  if (v.length > max) throw new PadError(`${name} is longer than ${max} characters`);
  return v;
};

function cleanProblem(p, existing, i) {
  const used = new Set(existing.map(x => x.id));
  let id = p.id == null ? '' : String(p.id).slice(0, 40).trim();
  if (!id) { let n = existing.length + 1 + i; id = 'P' + n; while (used.has(id)) id = 'P' + ++n; }
  if (used.has(id)) throw new PadError(`duplicate problem id "${id}"`);
  const pts = p.points == null || p.points === '' ? null : Number(p.points);
  return { id, statement: str(p.statement, LIMITS.statement, 'statement'), points: Number.isFinite(pts) ? pts : null,
    section: str(p.section, LIMITS.section, 'section') || '', work: str(p.work, LIMITS.work, 'work') };
}

export function makePad({ id, type = 'problemset', title = '', problems = [], macros = '', work = '' }, now = Date.now()) {
  if (!TYPES.includes(type)) throw new PadError(`type must be one of ${TYPES.join(', ')}`);
  if (!Array.isArray(problems) || problems.length > LIMITS.problems) throw new PadError(`problems must be an array of at most ${LIMITS.problems}`);
  const pad = { id, type, title: str(title, LIMITS.title, 'title'), macros: str(macros, LIMITS.macros, 'macros'), problems: [], feedback: [], version: 1, created: now, updated: now, ttlDays: LIMITS.ttlDays };
  if (type === 'scratch') pad.problems.push({ id: 'pad', statement: '', points: null, section: '', work: str(work, LIMITS.work, 'work') });
  problems.forEach((p, i) => pad.problems.push(cleanProblem(p || {}, pad.problems, i)));
  return pad;
}

const touch = (pad, now) => { pad.version++; pad.updated = now; return pad; };
const view = pad => pad; // the whole pad is the public view: ids are the only secret and nothing else is stored

export const ops = {
  get(pad, { since } = {}) {
    if (since != null && Number(since) === pad.version) return { unchanged: true, version: pad.version };
    return view(pad);
  },
  addProblems(pad, { problems }, now) {
    if (!Array.isArray(problems) || !problems.length) throw new PadError('problems must be a non-empty array');
    if (pad.problems.length + problems.length > LIMITS.problems) throw new PadError(`a pad holds at most ${LIMITS.problems} problems`);
    const added = [];
    problems.forEach((p, i) => { const c = cleanProblem(p || {}, pad.problems, i); pad.problems.push(c); added.push(c.id); });
    touch(pad, now); return { pad, added };
  },
  saveWork(pad, { problem_id, text }, now) {
    const p = pad.problems.find(x => x.id === problem_id);
    if (!p) throw new PadError(`unknown problem_id "${problem_id}"`, 404);
    const w = str(text ?? '', LIMITS.work, 'work');
    if (p.work === w) return { pad, changed: false };
    p.work = w; touch(pad, now); return { pad, changed: true };
  },
  seedWork(pad, { items, overwrite = false }, now) {
    if (!Array.isArray(items) || !items.length) throw new PadError('items must be a non-empty array');
    const plan = items.map(it => {
      const p = pad.problems.find(x => x.id === (it && it.problem_id));
      if (!p) throw new PadError(`unknown problem_id "${it && it.problem_id}"`, 404);
      return [p, str(it.work ?? '', LIMITS.work, 'work')];
    });
    const busy = plan.filter(([p, w]) => p.work.trim() && p.work !== w).map(([p]) => p.id);
    if (busy.length && !overwrite) throw new PadError(`problem(s) ${busy.join(', ')} already have student work; ask the student, then retry with overwrite: true`, 409);
    const seeded = [];
    for (const [p, w] of plan) if (p.work !== w) { p.work = w; seeded.push(p.id); }
    if (!seeded.length) return { pad, changed: false, seeded };
    touch(pad, now); return { pad, seeded };
  },
  setMeta(pad, { title, macros }, now) {
    if (title !== undefined) pad.title = str(title, LIMITS.title, 'title');
    if (macros !== undefined) pad.macros = str(macros, LIMITS.macros, 'macros');
    touch(pad, now); return { pad };
  },
  addFeedback(pad, { items }, now) {
    if (!Array.isArray(items) || !items.length) throw new PadError('items must be a non-empty array');
    if (pad.feedback.length + items.length > LIMITS.feedback) throw new PadError(`a pad holds at most ${LIMITS.feedback} feedback notes; clear some first`);
    const ids = [];
    for (const it of items) {
      const pid = it && (it.problem_id ?? it.problem);
      if (!pad.problems.some(x => x.id === pid)) throw new PadError(`unknown problem_id "${pid}"`, 404);
      const sev = it.severity ?? it.sev ?? 'note';
      if (!SEVERITIES.includes(sev)) throw new PadError(`severity must be one of ${SEVERITIES.join(', ')}`);
      const id = 'f_' + hex(4);
      pad.feedback.push({ id, problem_id: pid, anchor: str(it.anchor, LIMITS.anchor, 'anchor'), severity: sev, message: str(it.message, LIMITS.message, 'message', { required: true }), t: now });
      ids.push(id);
    }
    touch(pad, now); return { pad, ids };
  },
  clearFeedback(pad, { ids, problem_id } = {}, now) {
    const before = pad.feedback.length;
    pad.feedback = pad.feedback.filter(f => !(ids ? ids.includes(f.id) : problem_id ? f.problem_id === problem_id : true));
    const removed = before - pad.feedback.length;
    if (removed) touch(pad, now); return { pad, removed };
  },
};

// Plain-text digest for the AI: statement, the student's raw LaTeX, and notes already given.
export function digest(pad) {
  const lines = [`${pad.title || 'Untitled'} (${pad.type}, id ${pad.id}, version ${pad.version})`];
  for (const p of pad.problems) {
    lines.push('', `## ${p.id}${p.section ? ` [${p.section}]` : ''}${p.points != null ? ` (${p.points} pts)` : ''}`);
    if (p.statement) lines.push('Statement: ' + p.statement);
    lines.push('Student LaTeX:', p.work.trim() ? p.work : '(empty)');
    const fb = pad.feedback.filter(f => f.problem_id === p.id);
    if (fb.length) { lines.push('Notes already given:'); fb.forEach(f => lines.push(`- [${f.severity}] on "${f.anchor}": ${f.message} (${f.id})`)); }
  }
  return lines.join('\n');
}

// Dispatcher used by the Durable Object (and tests). Enforces a per-pad write rate and bumps expiry.
export async function run(store, op, args = {}, now = Date.now()) {
  if (op === 'create') {
    if (await store.load()) throw new PadError('pad already exists', 409);
    const pad = makePad(args, now); await store.save(pad, now); return pad;
  }
  const pad = await store.load();
  if (!pad) throw new PadError('pad not found (it may have expired)', 404);
  if (op === 'delete') { await store.remove(); return { deleted: true }; }
  const fn = ops[op]; if (!fn) throw new PadError('unknown op ' + op);
  if (op === 'get') return fn(pad, args);
  const recent = (store.writes ||= []).filter(t => now - t < 60000);
  if (recent.length >= LIMITS.writesPerMinute) throw new PadError('too many writes to this pad, slow down', 429);
  recent.push(now); store.writes = recent;
  const r = fn(pad, args, now);
  if (r.changed === false || r.removed === 0) return { ...r, pad: undefined, version: pad.version, unchanged: true };
  await store.save(r.pad, now);
  return { ...r, pad: undefined, version: r.pad.version, ...(op === 'saveWork' ? {} : { pad: r.pad }) };
}
