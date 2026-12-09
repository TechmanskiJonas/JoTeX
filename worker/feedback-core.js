// Product feedback validation and token check: pure, no Cloudflare imports (unit-tested in Node).
export const FB = { kinds: ['bug', 'idea', 'other'], minMessage: 3, message: 4000, email: 200, context: 4000, pad: 60000, keepDays: 365, maxRows: 5000 };
export class FeedbackError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

export function cleanFeedback(b = {}) {
  if (b.website) throw new FeedbackError('rejected', 400); // honeypot: humans never fill this hidden field
  const kind = FB.kinds.includes(b.kind) ? b.kind : 'other';
  const message = typeof b.message === 'string' ? b.message.trim() : '';
  if (message.length < FB.minMessage) throw new FeedbackError('Please write a few words.');
  if (message.length > FB.message) throw new FeedbackError(`Feedback is limited to ${FB.message} characters.`);
  let email = typeof b.email === 'string' ? b.email.trim() : '';
  if (email.length > FB.email || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new FeedbackError('That email address does not look right. Leave it empty to stay anonymous.');
  const context = b.context && typeof b.context === 'object' ? JSON.stringify(b.context).slice(0, FB.context) : '';
  const pad = typeof b.pad === 'string' ? b.pad.slice(0, FB.pad) : '';
  return { kind, message, email, context, pad, source: b.source === 'ai' ? 'ai' : b.source === 'panel' ? 'panel' : 'web' };
}

// Constant-time comparison for the admin token.
export function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length; for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
