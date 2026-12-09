// Minimal MCP Apps (SEP-1865) view-side bridge over postMessage JSON-RPC. Used only when embedded in a host.
export function createHost() {
  const pending = new Map(); let id = 0, ctx = {}, resolveCtx; const listeners = {};
  const send = m => window.parent.postMessage({ jsonrpc: '2.0', ...m }, '*');
  const request = (method, params, ms = 15000) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); send({ id: i, method, params }); setTimeout(() => { if (pending.delete(i)) rej(new Error('timeout')); }, ms); });
  const notify = (method, params) => send({ method, params });
  const emit = (n, p) => (listeners[n] || []).forEach(f => f(p));
  window.addEventListener('message', e => {
    if (e.source !== window.parent) return;
    const m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    if (m.method === undefined && m.id !== undefined) { const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.rej(new Error(m.error.message || 'error')) : p.res(m.result); } return; }
    if (m.method === 'ui/notifications/host-context-changed') { ctx = { ...ctx, ...m.params }; emit('context', ctx); }
    else if (m.method === 'ui/notifications/tool-result') emit('tool-result', m.params);
    else if (m.method === 'ui/notifications/tool-input') emit('tool-input', m.params);
    else if (m.method === 'ui/resource-teardown') send({ id: m.id, result: {} });
    else if (m.method === 'ping' && m.id !== undefined) send({ id: m.id, result: {} });
  });
  return {
    on(n, f) { (listeners[n] ||= []).push(f); },
    get context() { return ctx; },
    async init() {
      const r = await request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'JoTeX', version: '0.1.0' }, clientInfo: { name: 'JoTeX', version: '0.1.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] } });
      ctx = r.hostContext || {}; this.hostInfo = r.hostInfo || {}; notify('ui/notifications/initialized', {}); emit('context', ctx); return r;
    },
    callTool: (name, args) => request('tools/call', { name, arguments: args }),
    sendMessage: text => request('ui/message', { role: 'user', content: [{ type: 'text', text }] }).then(r => { if (r && r.isError) throw new Error('rejected'); return r; }),
    updateModelContext: text => request('ui/update-model-context', { content: [{ type: 'text', text }] }).catch(() => {}),
    requestDisplayMode: mode => request('ui/request-display-mode', { mode }),
    openLink: url => request('ui/open-link', { url }),
    size: (width, height) => notify('ui/notifications/size-changed', { width, height }),
  };
}
