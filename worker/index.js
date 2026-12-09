import { handleRpc } from './mcp.js';
import { newPadId } from './model.js';
export { Pad } from './pad.js';
export { Feedback } from './feedback.js';
import { cleanFeedback, sameToken } from './feedback-core.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,authorization,mcp-protocol-version,mcp-session-id', 'access-control-max-age': '86400' };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const ID = /^[0-9a-f]{32}$/;
const fbStub = env => env.FEEDBACK.get(env.FEEDBACK.idFromName('all'));
const MAX_BODY = 400_000;

async function limited(env, request, kind) {
  if (!env.WRITE_LIMIT) return false; // not configured (local tests)
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const lim = kind === 'feedback' ? env.FEEDBACK_LIMIT : kind === 'write' ? env.WRITE_LIMIT : env.READ_LIMIT;
  if (!lim) return false;
  const { success } = await lim.limit({ key: ip });
  return !success;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = url.origin;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const call = async (id, op, args) => {
      if (!ID.test(String(id || ''))) throw Object.assign(new Error('pad not found'), { status: 404 });
      const r = await env.PAD.get(env.PAD.idFromName(id)).call(op, args);
      if (r && r.error) throw Object.assign(new Error(r.error), { status: r.status || 400 });
      return r;
    };
    const readBody = async () => { const t = await request.text(); if (t.length > MAX_BODY) throw Object.assign(new Error('request too large'), { status: 413 }); return t ? JSON.parse(t) : {}; };

    try {
      if (url.pathname === '/mcp') {
        if (request.method !== 'POST') return new Response('JoTeX MCP endpoint: POST JSON-RPC here.', { status: 405, headers: { allow: 'POST', ...CORS } });
        if (await limited(env, request, 'write')) return json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Rate limited, slow down' } }, 429);
        const body = await readBody();
        const ctx = { origin, call, newId: newPadId, submitFeedback: async b => { if (await limited(env, request, 'feedback')) throw Object.assign(new Error('Too much feedback from here right now. Try again in a minute.'), { status: 429 }); return fbStub(env).add(cleanFeedback(b)); }, embedHtml: async () => (await (await env.ASSETS.fetch(new Request(origin + '/embed'))).text()).replaceAll('__ORIGIN__', origin) };
        const run1 = async m => { try { return await handleRpc(m, ctx); } catch (e) { return { jsonrpc: '2.0', id: m.id ?? null, error: { code: e.status === 404 ? -32002 : -32603, message: e.status ? e.message : 'Internal error' } }; } };
        if (Array.isArray(body)) { const rs = (await Promise.all(body.map(run1))).filter(Boolean); return rs.length ? json(rs) : new Response(null, { status: 202, headers: CORS }); }
        const r = await run1(body);
        return r ? json(r) : new Response(null, { status: 202, headers: CORS });
      }
      if (url.pathname === '/api/feedback' || url.pathname.startsWith('/api/feedback/')) {
        if (request.method === 'POST' && url.pathname === '/api/feedback') {
          if (await limited(env, request, 'feedback')) return json({ error: 'Too much feedback from here right now. Try again in a minute.' }, 429);
          return json(await fbStub(env).add(cleanFeedback(await readBody())), 201);
        }
        // Owner-only reading: needs the FEEDBACK_TOKEN secret. Without the secret the endpoint does not exist.
        if (!env.FEEDBACK_TOKEN) return json({ error: 'not found' }, 404);
        const tok = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
        if (!sameToken(tok, env.FEEDBACK_TOKEN)) return json({ error: 'unauthorized' }, 401);
        if (request.method === 'GET') return json(await fbStub(env).list(Number(url.searchParams.get('limit')) || 100));
        if (request.method === 'DELETE') return json(await fbStub(env).remove(decodeURIComponent(url.pathname.split('/')[3] || '')));
        return json({ error: 'not found' }, 404);
      }
      if (url.pathname.startsWith('/api/')) {
        const write = request.method !== 'GET';
        if (await limited(env, request, write ? 'write' : 'read')) return json({ error: 'rate limited' }, 429);
        const parts = url.pathname.split('/').filter(Boolean); // api, pads, :id
        if (parts[1] !== 'pads') return json({ error: 'not found' }, 404);
        if (parts.length === 2 && request.method === 'POST') {
          const b = await readBody(), id = newPadId();
          return json(await call(id, 'create', { id, type: b.type, title: b.title, problems: b.problems, macros: b.macros }), 201);
        }
        const id = parts[2];
        if (parts.length === 3 && request.method === 'GET') return json(await call(id, 'get', { since: url.searchParams.get('since') }));
        if (parts.length === 3 && request.method === 'DELETE') return json(await call(id, 'delete'));
        if (parts.length === 3 && request.method === 'PUT') { const b = await readBody(); return json(await call(id, 'setMeta', b)); }
        if (parts.length === 5 && parts[3] === 'work' && request.method === 'PUT') { const b = await readBody(); return json(await call(id, 'saveWork', { problem_id: decodeURIComponent(parts[4]), text: b.text })); }
        if (parts.length === 4 && parts[3] === 'feedback' && request.method === 'DELETE') { const b = await readBody().catch(() => ({})); return json(await call(id, 'clearFeedback', { ids: b.ids })); }
        return json({ error: 'not found' }, 404);
      }
    } catch (e) {
      if (e instanceof SyntaxError) return json({ error: 'invalid JSON' }, 400);
      if (e && e.status) return json({ error: e.message }, e.status);
      console.error(e); return json({ error: 'internal error' }, 500);
    }
    return env.ASSETS.fetch(request);
  },
};
