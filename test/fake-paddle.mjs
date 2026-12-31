// Paddle, played by this file: the few parts of its API that ELT Suite uses, with the answers and events in the shapes of
// Paddle's own API description. Nothing here reaches Paddle. Used by the unit and emulator tests, and by the pages in the
// browser (test/mock/payments.ts). `state` is plain data, so the browser can keep it between pages.
const PENCE = { teacher: 500, ai: 800, video: 1200 };
export const PRICE = Object.fromEntries(Object.keys(PENCE).map((p) => [p, { month: `pri_${p.padEnd(20, '0')}month0`, year: `pri_${p.padEnd(20, '0')}year00` }]));
export const KEYS = {
  sandbox: { api: 'pdl_sdbx_apikey_' + 'a'.repeat(26) + '_' + 'B'.repeat(22) + '_AbC', webhook: 'pdl_ntfset_' + 'c'.repeat(26) + '_' + 'D'.repeat(32), token: 'test_' + 'e'.repeat(27) },
  live: { api: 'pdl_live_apikey_' + 'f'.repeat(26) + '_' + 'G'.repeat(22) + '_XyZ', webhook: 'pdl_ntfset_' + 'h'.repeat(26) + '_' + 'J'.repeat(32), token: 'live_' + 'k'.repeat(27) },
};
export const EVENTS = ['subscription.created', 'subscription.activated', 'subscription.updated', 'subscription.past_due', 'subscription.paused', 'subscription.resumed', 'subscription.canceled', 'transaction.completed', 'adjustment.created', 'adjustment.updated'];
const DAY = 864e5;
const later = (iso, months) => { const d = new Date(iso), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.toISOString(); };
const monthsOf = (price) => (price.billing_cycle.interval === 'year' ? 12 : 1);

export function newState(env = 'sandbox', link = 'https://us-central1-lesson-lit.cloudfunctions.net/paddleWebhook?for=' + env) {
  return {
    env, n: 0, now: Date.now(), events: [], calls: [], customers: {}, transactions: {}, subscriptions: {}, defaultUrl: 'https://eltsuite.com/settings', down: false,
    prices: Object.fromEntries(Object.entries(PENCE).flatMap(([p, amount]) => ['month', 'year'].map((every) => [PRICE[p][every], { id: PRICE[p][every], status: 'active', tax_mode: 'internal', trial_period: null, billing_cycle: { interval: every, frequency: 1 }, unit_price: { amount: String(amount * (every === 'year' ? 12 : 1)), currency_code: 'GBP' } }]))),
    destinations: [{ id: 'ntfset_1', destination: link, active: true, traffic_source: 'all', subscribed_events: EVENTS.map((name) => ({ name })), endpoint_secret_key: KEYS[env].webhook }],
  };
}

export function fakePaddle(state) {
  const s = state, id = (kind) => `${kind}_${String(++s.n).padStart(26, '0')}`;
  // Paddle's times go to the microsecond, and every event has a later one than the last.
  const stamp = () => new Date(s.now += 1000).toISOString().replace('Z', '123Z');
  const tell = (event_type, data) => { const e = { event_id: id('evt'), event_type, occurred_at: stamp(), notification_id: id('ntf'), data: structuredClone(data) }; s.events.push(e); return e; };
  const item = (price) => ({ quantity: 1, price: s.prices[price] });
  const bill = (sub, origin, price) => {
    const t = { id: id('txn'), status: 'completed', origin, customer_id: sub.customer_id, subscription_id: sub.id, currency_code: 'GBP', custom_data: sub.custom_data, items: [item(price)] };
    s.transactions[t.id] = t; tell('transaction.completed', t); return t;
  };
  const refuse = (status, code) => { throw Object.assign(Error(code), { status, code }); };
  const api = {
    /** The teacher pays for a transaction in Paddle's window. */
    pay(txn) {
      const t = s.transactions[txn] ?? refuse(404, 'entity_not_found'), price = t.items[0].price, start = new Date(s.now).toISOString(), end = later(start, monthsOf(price));
      const sub = { id: id('sub'), status: 'active', customer_id: t.customer_id, currency_code: 'GBP', custom_data: t.custom_data, items: [item(price.id)], current_billing_period: { starts_at: start, ends_at: end }, next_billed_at: end, canceled_at: null, scheduled_change: null, billing_cycle: price.billing_cycle };
      s.subscriptions[sub.id] = sub;
      Object.assign(t, { status: 'completed', origin: 'api', subscription_id: sub.id });
      tell('subscription.created', { ...sub, transaction_id: t.id }); tell('subscription.activated', sub); tell('transaction.completed', t);
      return sub;
    },
    /** The next payment is due, and goes through (or not). */
    renew(subId, ok = true) {
      const sub = s.subscriptions[subId], price = sub.items[0].price;
      s.now = Math.max(s.now, Date.parse(sub.next_billed_at));
      if (sub.status === 'active') { sub.current_billing_period = { starts_at: sub.next_billed_at, ends_at: later(sub.next_billed_at, monthsOf(price)) }; sub.next_billed_at = sub.current_billing_period.ends_at; }
      if (!ok) { sub.status = 'past_due'; tell('subscription.past_due', sub); return null; }
      sub.status = 'active'; tell('subscription.updated', sub);
      return bill(sub, 'subscription_recurring', price.id);
    },
    /** The paid time has run out after a cancellation, or it is stopped at once. */
    end(subId) { const sub = s.subscriptions[subId]; if (sub.scheduled_change) s.now = Math.max(s.now, Date.parse(sub.scheduled_change.effective_at)); Object.assign(sub, { status: 'canceled', canceled_at: new Date(s.now).toISOString(), scheduled_change: null, next_billed_at: null, current_billing_period: null }); tell('subscription.canceled', sub); },
    /** Money back. In live Paddle looks at most refunds first, so one is made and then approved. */
    refund(txn, { type = 'full', action = 'refund', approve = true } = {}) {
      const t = s.transactions[txn], a = { id: id('adj'), action, type, transaction_id: txn, subscription_id: t.subscription_id, customer_id: t.customer_id, status: action === 'refund' ? 'pending_approval' : 'approved' };
      tell('adjustment.created', a);
      if (action === 'refund') { a.status = approve ? 'approved' : 'rejected'; tell('adjustment.updated', a); }
      return a;
    },
    /** The events since the last time, and none after. */
    take() { return s.events.splice(0); },
  };
  const route = (method, path, body, query) => {
    const [, kind, one, more] = path.split('/');
    if (kind === 'prices' && !one) return Object.values(s.prices).slice(0, 1);
    if (kind === 'prices') return s.prices[one] ?? refuse(404, 'entity_not_found');
    if (kind === 'notification-settings') return s.destinations;
    if (path === '/settings/checkout-url') return { default_url: s.defaultUrl };
    if (kind === 'customers' && more === 'portal-sessions') return s.customers[one] ? { id: id('cpls'), urls: { general: { overview: `https://${s.env === 'sandbox' ? 'sandbox-' : ''}customer-portal.paddle.com/cpl_1?token=pga_1` }, subscriptions: [] } } : refuse(404, 'entity_not_found');
    if (kind === 'customers' && method === 'GET') return Object.values(s.customers).filter((c) => c.email === query.get('email'));
    if (kind === 'customers') { if (Object.values(s.customers).some((c) => c.email === body.email)) refuse(409, 'customer_already_exists'); const c = { id: id('ctm'), email: body.email, status: 'active' }; s.customers[c.id] = c; return c; }
    if (kind === 'transactions') {
      if (!s.defaultUrl) refuse(400, 'transaction_default_checkout_url_not_set');
      if (!s.prices[body.items[0].price_id]) refuse(400, 'transaction_price_not_found');
      const t = { id: id('txn'), status: 'draft', origin: 'api', customer_id: body.customer_id, custom_data: body.custom_data, items: body.items.map((i) => item(i.price_id)) }; s.transactions[t.id] = t; return t;
    }
    if (kind !== 'subscriptions') refuse(404, 'not_found');
    const sub = s.subscriptions[one] ?? refuse(404, 'entity_not_found');
    if (method === 'GET') return sub;
    if (more === 'cancel') {
      if (sub.status === 'canceled') refuse(400, 'subscription_update_when_canceled');
      if (body.effective_from === 'immediately') { api.end(one); return sub; }
      sub.scheduled_change = { action: 'cancel', effective_at: sub.next_billed_at, resume_at: null }; tell('subscription.updated', sub); return sub;
    }
    if (body.items) {
      const price = body.items[0].price_id, from = Number(sub.items[0].price.unit_price.amount) / monthsOf(sub.items[0].price), to = Number(s.prices[price].unit_price.amount), sameLength = monthsOf(s.prices[price]) === monthsOf(sub.items[0].price);
      const amount = to - from, update_summary = { result: { action: amount < 0 ? 'credit' : 'charge', amount: String(Math.abs(amount)), currency_code: 'GBP' } };
      if (more === 'preview') return { ...sub, update_summary };
      if (s.cardRefused) refuse(400, 'subscription_payment_declined');
      sub.items = [item(price)];
      if (!sameLength) { const start = new Date(s.now).toISOString(), end = later(start, monthsOf(s.prices[price])); sub.current_billing_period = { starts_at: start, ends_at: end }; sub.next_billed_at = end; sub.billing_cycle = s.prices[price].billing_cycle; }
      tell('subscription.updated', sub); if (amount > 0) bill(sub, 'subscription_update', price); return sub;
    }
    if (body.next_billed_at) { if (body.proration_billing_mode !== 'do_not_bill' || sub.scheduled_change || sub.status !== 'active') refuse(400, 'bad_request'); sub.next_billed_at = body.next_billed_at; sub.current_billing_period = { ...sub.current_billing_period, ends_at: body.next_billed_at }; tell('subscription.updated', sub); return sub; }
    if (body.scheduled_change === null) { sub.scheduled_change = null; tell('subscription.updated', sub); return sub; }
    return refuse(400, 'bad_request');
  };
  const reply = (status, data) => ({ ok: status < 300, status, json: async () => structuredClone(data) });
  /** In place of fetch. Only Paddle's two addresses, with the right key for each. */
  api.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const u = new URL(url), sent = body ? JSON.parse(body) : undefined;
    s.calls.push(`${method} ${u.pathname}`);
    if (s.down) throw Error('offline');
    if (u.origin !== (s.env === 'sandbox' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com')) return reply(403, { error: { code: 'forbidden' } });
    if (headers.Authorization !== `Bearer ${KEYS[s.env].api}`) return reply(403, { error: { code: 'authentication_malformed' } });
    try { return reply(200, { data: route(method, u.pathname, sent, u.searchParams) }); }
    catch (e) { if (!e.status) throw e; return reply(e.status, { error: { code: e.code, detail: 'Words from Paddle that may name teacher@example.com' } }); }
  };
  api.addDays = (n) => { s.now += n * DAY; };
  return api;
}
