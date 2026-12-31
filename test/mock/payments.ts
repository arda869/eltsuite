// Payments in the browser: the server's own code (functions/payments), on the stand-in databases, with Paddle played by
// test/fake-paddle.mjs. Keys never reach the page's storage; the stand-in keeps only that one was saved. Switches in
// localStorage: `mockPaddle` is Paddle's own data. window.__paddle(name, …args) plays Paddle: pay, renew, end, refund.
import { adminDb } from './quiz-admin';
import { fakePaddle, KEYS, newState } from '../fake-paddle.mjs';

(globalThis as any).process ??= { env: {} };
const db = adminDb as any;
const saved = () => JSON.parse(localStorage.getItem('mockPaddleKeys') ?? '{}');
const all = JSON.parse(localStorage.getItem('mockPaddle') ?? '{}'); // one copy for the page, so a late answer never puts an older one back
const paddle = () => { const env = JSON.parse(localStorage.getItem('mockfs') ?? '{}')['paymentSettings/main']?.mode ?? 'sandbox', state = (all[env] ??= newState(env)); state.now = Math.max(state.now, Date.now()); return { env, state, api: fakePaddle(state), keep: () => localStorage.setItem('mockPaddle', JSON.stringify(all)) }; };
const deps = (p: ReturnType<typeof paddle>) => ({
  fetchImpl: async (...a: unknown[]) => { const r = await (p.api.fetch as any)(...a); p.keep(); return r; },
  readSecret: async (name: string) => { if (!saved()[name]) throw Object.assign(Error('No key'), { code: 'failed-precondition' }); return KEYS[name.includes('LIVE') ? 'live' : 'sandbox'][name.endsWith('API') ? 'api' : 'webhook']; },
  storeSecret: async (name: string) => { localStorage.setItem('mockPaddleKeys', JSON.stringify({ ...saved(), [name]: true })); return { version: '1' }; },
  destroySecret: async (name: string) => { const x = saved(); delete x[name]; localStorage.setItem('mockPaddleKeys', JSON.stringify(x)); },
  secretMetadata: async (name: string) => ({ stored: !!saved()[name], status: 'not_checked', version: '1' }),
});
/** Paddle's events reach the server, as the webhook hands them on once a signature is checked. */
async function deliver(p: ReturnType<typeof paddle>) {
  const { applyEvent } = await import('../../functions/payments/apply.js'), { addFreeMonth } = await import('../../functions/payments/free-month.js'), { readSettings } = await import('../../functions/payments/settings.js');
  for (let more = p.api.take(); more.length; more = p.api.take()) for (const e of more) {
    const id = e.event_type.startsWith('subscription.') ? e.data.id : e.data.subscription_id;
    await applyEvent(db, p.env, e as any, id, ((await readSettings(db)) as any)[p.env].known);
    await addFreeMonth(db, id, deps(p) as any).catch(() => {});
  }
  p.keep();
}
export async function mockPayments(name: string, d: unknown) {
  const { getAuth } = await import('./auth'), u = getAuth().currentUser as { uid: string; email?: string | null; emailVerified?: boolean } | null;
  const auth = u && { uid: u.uid, token: { email: u.email ?? '', email_verified: u.emailVerified !== false } }, p = paddle();
  await new Promise((r) => setTimeout(r, 150));
  const out = name === 'adminPayments'
    ? await (await import('../../functions/payments/admin.js')).adminPaymentsCall(db, auth, d, deps(p) as any)
    : await (await import('../../functions/payments/teacher.js')).teacherPaymentsCall(db, auth, d, deps(p) as any);
  p.keep();
  window.setTimeout(() => void deliver(p), 300);
  return out;
}
(window as any).__paddle = async (what: 'pay' | 'renew' | 'end' | 'refund', ...a: unknown[]) => { const p = paddle(), r = (p.api[what] as any)(...a); p.keep(); await deliver(p); return r?.id; };
/** The test message a super admin sends from Paddle, which proves the webhook. */
(window as any).__paddleTest = async () => { const env = paddle().env; await db.doc('paymentSettings/main').update({ [`${env}.webhook.provenAt`]: Date.now() }); };
