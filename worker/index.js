import { handleRpc, TOOLS, RESOURCE, serverInfo } from './mcp.js';
import { newPadId } from './model.js';
export { Pad } from './pad.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,mcp-protocol-version,mcp-session-id', 'access-control-max-age': '86400' };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const ID = /^[0-9a-f]{32}$/;
const MAX_BODY = 400_000;

async function limited(env, request, kind) {
  if (!env.WRITE_LIMIT) return false; // not configured (local tests)
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const lim = kind === 'write' ? env.WRITE_LIMIT : env.READ_LIMIT;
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
      if (url.pathname.startsWith('/.well-known/')) {
        const text = (s, type = 'text/plain') => new Response(s, { headers: { 'content-type': type + '; charset=utf-8', 'cache-control': 'public, max-age=300', ...CORS } });
        // ChatGPT app domain verification: set OPENAI_APPS_CHALLENGE as a plain-text variable.
        if (url.pathname === '/.well-known/openai-apps-challenge' && env.OPENAI_APPS_CHALLENGE) return text(String(env.OPENAI_APPS_CHALLENGE).trim());
        // Static server card for registries that cannot run a live scan.
        if (url.pathname === '/.well-known/mcp/server-card.json') return text(JSON.stringify({ serverInfo: serverInfo(origin), url: origin + '/mcp', transport: 'streamable-http', authentication: { required: false }, tools: TOOLS.filter(t => !t._meta?.ui?.visibility), resources: [RESOURCE], prompts: [] }, null, 2), 'application/json');
        // Glama connector ownership: set GLAMA_MAINTAINER_EMAIL as a plain-text variable.
        if (url.pathname === '/.well-known/glama.json' && env.GLAMA_MAINTAINER_EMAIL) return text(JSON.stringify({ $schema: 'https://glama.ai/mcp/schemas/connector.json', maintainers: [{ email: String(env.GLAMA_MAINTAINER_EMAIL).trim() }] }, null, 2), 'application/json');
        return new Response('Not found', { status: 404, headers: CORS });
      }
      if (url.pathname === '/mcp') {
        if (request.method !== 'POST') return new Response('JoTeX MCP endpoint: POST JSON-RPC here.', { status: 405, headers: { allow: 'POST', ...CORS } });
        if (await limited(env, request, 'write')) return json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Rate limited, slow down' } }, 429);
        const body = await readBody();
        const ctx = { origin, call, newId: newPadId, embedHtml: async () => (await (await env.ASSETS.fetch(new Request(origin + '/embed'))).text()).replaceAll('__ORIGIN__', origin) };
        const run1 = async m => { try { return await handleRpc(m, ctx); } catch (e) { return { jsonrpc: '2.0', id: m.id ?? null, error: { code: e.status === 404 ? -32002 : -32603, message: e.status ? e.message : 'Internal error' } }; } };
        if (Array.isArray(body)) { const rs = (await Promise.all(body.map(run1))).filter(Boolean); return rs.length ? json(rs) : new Response(null, { status: 202, headers: CORS }); }
        const r = await run1(body);
        return r ? json(r) : new Response(null, { status: 202, headers: CORS });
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
