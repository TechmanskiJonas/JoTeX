// Singleton Durable Object that stores product feedback (SQLite).
import { DurableObject } from 'cloudflare:workers';

import { FB } from './feedback-core.js';

export class Feedback extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS fb (id TEXT PRIMARY KEY, t INTEGER, kind TEXT, source TEXT, message TEXT, email TEXT, context TEXT, pad TEXT)`);
  }
  async add(f) {
    const id = 'fb_' + crypto.randomUUID().slice(0, 13), now = Date.now(), sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO fb VALUES (?,?,?,?,?,?,?,?)', id, now, f.kind, f.source, f.message, f.email, f.context, f.pad);
    sql.exec('DELETE FROM fb WHERE t < ?', now - FB.keepDays * 86400000);
    sql.exec('DELETE FROM fb WHERE id IN (SELECT id FROM fb ORDER BY t DESC LIMIT -1 OFFSET ?)', FB.maxRows);
    return { id };
  }
  async list(limit = 100) {
    return this.ctx.storage.sql.exec('SELECT * FROM fb ORDER BY t DESC LIMIT ?', Math.min(500, limit)).toArray()
      .map(r => ({ ...r, context: r.context ? JSON.parse(r.context) : null, date: new Date(r.t).toISOString() }));
  }
  async remove(id) { this.ctx.storage.sql.exec('DELETE FROM fb WHERE id = ?', id); return { deleted: true }; }
}
