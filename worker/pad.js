import { DurableObject } from 'cloudflare:workers';
import { run, LIMITS } from './model.js';

// One Durable Object per pad. Stores the whole pad as a single value; expires LIMITS.ttlDays after last activity.
export class Pad extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = {
      load: () => this.ctx.storage.get('pad'),
      save: async (pad, now) => {
        await this.ctx.storage.put('pad', pad);
        const target = now + LIMITS.ttlDays * 86400000, cur = await this.ctx.storage.getAlarm();
        if (!cur || target - cur > 86400000) await this.ctx.storage.setAlarm(target); // at most one alarm write per day
      },
      remove: async () => { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); },
    };
  }
  async call(op, args) {
    try { return await run(this.store, op, args); }
    catch (e) { if (e && e.status) return { error: e.message, status: e.status }; throw e; }
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
